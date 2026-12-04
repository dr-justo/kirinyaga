// Builds the data the site is drawn from, out of two open sources:
//
//   - elevation: Terrain Tiles on AWS (Mapzen "terrarium" encoding)
//   - trails, huts, peaks and tarns: OpenStreetMap
//
// Run with `npm run data`. Downloads are kept in .cache/ so a second run is
// offline; the results are committed, so a normal build never needs the network.

import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";

import { contours } from "d3-contour";
import { PNG } from "pngjs";

import { type Bounds, haversineKm, latToTileY, type LonLat, lonToTileX, toUnit } from "../src/lib/geo.ts";
import { correctionAt, type Stop } from "../src/lib/route.ts";
import { elevationAt, encodeTerrain, type TerrainMeta } from "../src/lib/terrain.ts";
import { ZONES } from "../src/lib/zones.ts";

// A square 44 km on a side with Batian, the highest summit, at its centre: wide
// enough to hold all three trailheads. This close to the equator a degree of
// longitude is as long as a degree of latitude, to within a few metres.
const BATIAN: LonLat = [37.3092, -0.1527];
const HALF_DEGREES = 0.198;
const BOUNDS: Bounds = {
  west: +(BATIAN[0] - HALF_DEGREES).toFixed(4),
  east: +(BATIAN[0] + HALF_DEGREES).toFixed(4),
  south: +(BATIAN[1] - HALF_DEGREES).toFixed(4),
  north: +(BATIAN[1] + HALF_DEGREES).toFixed(4),
};
const SIZE = 1024;
// Spacing of the elevation profile kept for each route, in kilometres.
const PROFILE_STEP_KM = 0.1;
const ZOOM = 12;
// Map extracts that hold the paths the route relations leave out: the summit
// area, and the stretch from the Met Station up to where the Naro Moru relation starts.
const MAP_AREAS = {
  "summit-map.json": "37.275,-0.185,37.345,-0.115",
  "met-station-map.json": "37.205,-0.180,37.232,-0.160",
};
const POINT_LENANA: LonLat = [37.31776, -0.15516];
// OpenStreetMap node for the highest summit, which is not tagged as a peak there.
const BATIAN_NODE = 294560693;
const USER_AGENT = "kirinyaga-field-guide/1.0 (+https://github.com/dr-justo/kirinyaga)";

/**
 * The three walking routes, each an OpenStreetMap hiking relation, with the
 * stops the guide names along them. A stop is found by the name OpenStreetMap
 * gives the place, or by a coordinate where the map has no name for it.
 * Altitudes are the Mountain Club of Kenya's figures ("mck") or, for the
 * Sirimon gate, those of Wielochowski's Mount Kenya Map and Guide ("ewp");
 * a stop without one is read off the elevation grid.
 */
interface StopSpec {
  name: string;
  at: string | LonLat;
  ele?: number;
  source?: "mck" | "ewp";
}
const ROUTES: { id: string; name: string; relation: number; stops: StopSpec[] }[] = [
  {
    id: "sirimon",
    name: "Sirimon",
    relation: 416424,
    stops: [
      { name: "Sirimon Gate", at: "Sirimon Gate", ele: 2650, source: "ewp" },
      { name: "Old Moses Camp", at: "Old Moses Camp", ele: 3350, source: "mck" },
      { name: "Shipton's Camp", at: "Shipton's Camp", ele: 4250, source: "mck" },
      { name: "Harris Tarn", at: "Harris Tarn" },
      { name: "Point Lenana", at: POINT_LENANA, ele: 4985, source: "mck" },
    ],
  },
  {
    id: "naro-moru",
    name: "Naro Moru",
    relation: 16195532,
    stops: [
      { name: "Met Station", at: "Met Station", ele: 3050, source: "mck" },
      { name: "Mackinder's Camp", at: "Mackinder's Hut", ele: 4200, source: "mck" },
      { name: "Austrian Hut", at: "Austrian Hut", ele: 4790, source: "mck" },
      { name: "Point Lenana", at: POINT_LENANA, ele: 4985, source: "mck" },
    ],
  },
  {
    id: "chogoria",
    name: "Chogoria",
    relation: 416423,
    stops: [
      { name: "Chogoria Gate", at: "Meru Mount Kenya Bandas", ele: 3000, source: "mck" },
      // The tarns are unnamed on the map; this is the group beside Mintos View.
      { name: "Hall Tarns", at: [37.34399, -0.1436], ele: 4230, source: "mck" },
      { name: "Simba Col", at: "Simba Col", ele: 4620, source: "mck" },
      { name: "Point Lenana", at: POINT_LENANA, ele: 4985, source: "mck" },
    ],
  },
];
const SUMMIT_CIRCUIT = 416426;

const root = new URL("../", import.meta.url);
const cacheDir = new URL(".cache/", root);

async function cached(name: string, url: string, init?: RequestInit): Promise<Buffer> {
  const file = new URL(name, cacheDir);
  if (existsSync(file)) return readFile(file);
  const response = await fetch(url, {
    ...init,
    headers: { "User-Agent": USER_AGENT, ...init?.headers },
  });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  await mkdir(cacheDir, { recursive: true });
  await writeFile(file, bytes);
  return bytes;
}

/* Elevation */

async function buildTerrain(): Promise<{ heights: Uint16Array; meta: TerrainMeta }> {
  const x0 = Math.floor(lonToTileX(BOUNDS.west, ZOOM));
  const x1 = Math.floor(lonToTileX(BOUNDS.east, ZOOM));
  const y0 = Math.floor(latToTileY(BOUNDS.north, ZOOM));
  const y1 = Math.floor(latToTileY(BOUNDS.south, ZOOM));
  const width = (x1 - x0 + 1) * 256;
  const height = (y1 - y0 + 1) * 256;
  const mosaic = new Float32Array(width * height);

  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const png = PNG.sync.read(
        await cached(
          `terrarium-${ZOOM}-${tx}-${ty}.png`,
          `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${ZOOM}/${tx}/${ty}.png`,
        ),
      );
      for (let py = 0; py < 256; py++) {
        for (let px = 0; px < 256; px++) {
          const i = (py * 256 + px) * 4;
          // Terrarium packs metres as red * 256 + green + blue / 256, offset by 32768.
          const metres = png.data[i] * 256 + png.data[i + 1] + png.data[i + 2] / 256 - 32768;
          mosaic[((ty - y0) * 256 + py) * width + (tx - x0) * 256 + px] = metres;
        }
      }
    }
  }

  const sample = ([lon, lat]: LonLat) => {
    const x = Math.min(width - 1.001, Math.max(0, (lonToTileX(lon, ZOOM) - x0) * 256 - 0.5));
    const y = Math.min(height - 1.001, Math.max(0, (latToTileY(lat, ZOOM) - y0) * 256 - 0.5));
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const tx = x - xi;
    const ty = y - yi;
    const at = (col: number, row: number) => mosaic[row * width + col];
    return (
      (at(xi, yi) * (1 - tx) + at(xi + 1, yi) * tx) * (1 - ty) +
      (at(xi, yi + 1) * (1 - tx) + at(xi + 1, yi + 1) * tx) * ty
    );
  };

  const heights = new Uint16Array(SIZE * SIZE);
  let min = Infinity;
  let max = -Infinity;
  for (let row = 0; row < SIZE; row++) {
    const lat = BOUNDS.north - (row / (SIZE - 1)) * (BOUNDS.north - BOUNDS.south);
    for (let col = 0; col < SIZE; col++) {
      const lon = BOUNDS.west + (col / (SIZE - 1)) * (BOUNDS.east - BOUNDS.west);
      const metres = Math.round(sample([lon, lat]));
      heights[row * SIZE + col] = metres;
      min = Math.min(min, metres);
      max = Math.max(max, metres);
    }
  }
  return { heights, meta: { ...BOUNDS, size: SIZE, min, max } };
}

/* OpenStreetMap */

interface OsmElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  nodes?: number[];
  members?: { type: string; ref: number }[];
  tags?: Record<string, string>;
}

const WALKABLE = new Set(["path", "track", "footway", "steps", "unclassified"]);

async function osm(name: string, path: string): Promise<OsmElement[]> {
  const bytes = await cached(name, `https://api.openstreetmap.org/api/0.6/${path}`);
  return (JSON.parse(bytes.toString("utf8")) as { elements: OsmElement[] }).elements;
}

/** Named places over the whole area, from Overpass (mirrors tried in turn). */
async function overpassPlaces(): Promise<OsmElement[]> {
  const file = new URL("overpass-places.json", cacheDir);
  if (!existsSync(file)) {
    const box = `${BOUNDS.south},${BOUNDS.west},${BOUNDS.north},${BOUNDS.east}`;
    const query =
      `[out:json][timeout:60];(node["natural"="peak"](${box});` +
      `node["tourism"~"alpine_hut|wilderness_hut|camp_site"](${box});` +
      `way["tourism"~"alpine_hut|wilderness_hut|camp_site"](${box});` +
      `node["barrier"="gate"]["name"](${box}););out center tags;`;
    const mirrors = [
      "https://overpass-api.de/api/interpreter",
      "https://overpass.private.coffee/api/interpreter",
    ];
    for (const mirror of mirrors) {
      const response = await fetch(mirror, {
        method: "POST",
        headers: { "User-Agent": USER_AGENT },
        body: new URLSearchParams({ data: query }),
      });
      const text = await response.text();
      if (response.ok && text.startsWith("{")) {
        await writeFile(file, text);
        break;
      }
    }
  }
  return (JSON.parse(await readFile(file, "utf8")) as { elements: OsmElement[] }).elements;
}

class Graph {
  readonly position = new Map<number, LonLat>();
  private readonly edges = new Map<number, { to: number; km: number }[]>();

  addWay(ids: number[]) {
    for (let i = 0; i < ids.length - 1; i++) {
      const a = this.position.get(ids[i]);
      const b = this.position.get(ids[i + 1]);
      if (!a || !b) continue;
      const km = haversineKm(a, b);
      this.link(ids[i], ids[i + 1], km);
      this.link(ids[i + 1], ids[i], km);
    }
  }

  private link(from: number, to: number, km: number) {
    const list = this.edges.get(from) ?? [];
    list.push({ to, km });
    this.edges.set(from, list);
  }

  nearest(point: LonLat, among: Iterable<number> = this.edges.keys()): number {
    let best = -1;
    let bestKm = Infinity;
    for (const id of among) {
      const km = haversineKm(point, this.position.get(id)!);
      if (km < bestKm) [best, bestKm] = [id, km];
    }
    return best;
  }

  /** Shortest walk between two nodes, as node ids. */
  path(from: number, to: number): number[] {
    const distance = new Map<number, number>([[from, 0]]);
    const previous = new Map<number, number>();
    const done = new Set<number>();
    const queue: [number, number][] = [[0, from]];
    while (queue.length > 0) {
      queue.sort((a, b) => b[0] - a[0]);
      const [km, id] = queue.pop()!;
      if (done.has(id)) continue;
      done.add(id);
      if (id === to) break;
      for (const edge of this.edges.get(id) ?? []) {
        const next = km + edge.km;
        if (next < (distance.get(edge.to) ?? Infinity)) {
          distance.set(edge.to, next);
          previous.set(edge.to, id);
          queue.push([next, edge.to]);
        }
      }
    }
    if (!done.has(to)) throw new Error(`no path from ${from} to ${to}`);
    const ids = [to];
    while (ids[0] !== from) ids.unshift(previous.get(ids[0])!);
    return ids;
  }
}

/** Douglas-Peucker: drop points that sit within `tolerance` km of the simplified line. */
function simplify(points: LonLat[], tolerance: number): number[] {
  const keep = new Set([0, points.length - 1]);
  const stack: [number, number][] = [[0, points.length - 1]];
  const kmPerDegree = 111.2;
  while (stack.length > 0) {
    const [first, last] = stack.pop()!;
    const [ax, ay] = points[first];
    const [bx, by] = points[last];
    const length = Math.hypot(bx - ax, by - ay) || 1e-12;
    let worst = -1;
    let worstKm = tolerance;
    for (let i = first + 1; i < last; i++) {
      const [px, py] = points[i];
      const km = (Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / length) * kmPerDegree;
      if (km > worstKm) [worst, worstKm] = [i, km];
    }
    if (worst >= 0) {
      keep.add(worst);
      stack.push([first, worst], [worst, last]);
    }
  }
  return [...keep].sort((a, b) => a - b);
}

interface Place {
  name: string;
  kind: "peak" | "hut" | "camp" | "gate" | "tarn" | "col" | "glacier";
  lon: number;
  lat: number;
  /** Metres. `surveyed` when OpenStreetMap records it, otherwise read off the elevation grid. */
  ele: number;
  surveyed: boolean;
}

function placeKind(tags: Record<string, string>): Place["kind"] | null {
  if (tags.natural === "peak") return "peak";
  if (tags.natural === "glacier") return "glacier";
  if (tags.natural === "water") return "tarn";
  if (tags.mountain_pass === "yes" || tags.natural === "saddle") return "col";
  if (tags.barrier === "gate") return "gate";
  if (tags.tourism === "camp_site") return "camp";
  if (tags.tourism === "alpine_hut" || tags.tourism === "wilderness_hut") return "hut";
  return null;
}

/* Build */

const { heights, meta } = await buildTerrain();
const packed = encodeTerrain(heights, SIZE);
await mkdir(new URL("public/data/", root), { recursive: true });
// Gzipped here and unpacked by the browser, because hosts do not compress binary files themselves.
const terrainFile = gzipSync(packed, { level: 9 });
await writeFile(new URL("public/data/terrain.bin", root), terrainFile);

const graph = new Graph();
const relationWays = new Map<number, number[][]>();
const wayNodes = new Map<number, number[]>();
const sources: OsmElement[][] = [];
for (const [file, box] of Object.entries(MAP_AREAS)) {
  sources.push(await osm(file, `map.json?bbox=${box}`));
}
const mapElements = sources.flat();
for (const id of [...ROUTES.map((route) => route.relation), SUMMIT_CIRCUIT]) {
  sources.push(await osm(`relation-${id}.json`, `relation/${id}/full.json`));
}
for (const elements of sources) {
  for (const element of elements) {
    if (element.type === "node") graph.position.set(element.id, [element.lon!, element.lat!]);
    if (element.type === "way") wayNodes.set(element.id, element.nodes!);
  }
}
for (const elements of sources) {
  for (const element of elements) {
    if (element.type === "way" && WALKABLE.has(element.tags?.highway ?? "")) {
      graph.addWay(element.nodes!);
    }
    if (element.type === "relation") {
      const ways = element
        .members!.filter((member) => member.type === "way")
        .map((member) => wayNodes.get(member.ref)!)
        .filter(Boolean);
      for (const way of ways) graph.addWay(way);
      relationWays.set(element.id, ways);
    }
  }
}

// Named places: the wider area from Overpass, the summit area from the map call.
const places: Place[] = [];
const seen = new Set<string>();
const [batian] = await osm(`node-${BATIAN_NODE}.json`, `node/${BATIAN_NODE}.json`);
const named: OsmElement[] = [
  // Surveyed height from the Mountain Club of Kenya; position from OpenStreetMap.
  { ...batian, tags: { name: "Batian", natural: "peak", ele: "5199" } },
  ...(await overpassPlaces()),
  ...mapElements,
];
for (const element of named) {
  const tags = element.tags ?? {};
  const kind = placeKind(tags);
  if (!kind || !tags.name) continue;
  let point: LonLat | null = null;
  if (element.type === "node") point = [element.lon!, element.lat!];
  else if (element.center) point = [element.center.lon, element.center.lat];
  else if (element.nodes) {
    const ring = element.nodes.map((id) => graph.position.get(id)).filter(Boolean) as LonLat[];
    if (ring.length > 0) {
      point = [
        ring.reduce((sum, p) => sum + p[0], 0) / ring.length,
        ring.reduce((sum, p) => sum + p[1], 0) / ring.length,
      ];
    }
  }
  if (!point) continue;
  const [u, v] = toUnit(BOUNDS, point);
  if (u < 0 || u > 1 || v < 0 || v > 1) continue;
  const key = `${kind}:${tags.name.toLowerCase()}`;
  if (seen.has(key)) continue;
  seen.add(key);
  const surveyed = /^\d+(\.\d+)?$/.test(tags.ele ?? "");
  places.push({
    name: tags.name,
    kind,
    lon: +point[0].toFixed(5),
    lat: +point[1].toFixed(5),
    ele: surveyed ? Math.round(Number(tags.ele)) : Math.round(elevationAt(heights, meta, point)),
    surveyed,
  });
}

const locate = (stop: StopSpec): LonLat => {
  if (typeof stop.at !== "string") return stop.at;
  const place = places.find((candidate) => candidate.name === stop.at);
  if (!place) throw new Error(`no place named ${stop.at}`);
  return [place.lon, place.lat];
};

const routes = ROUTES.map((spec) => {
  // Walk from stop to stop along the paths, so the line passes every stop.
  const nodes = spec.stops.map((stop) => graph.nearest(locate(stop)));
  const line: LonLat[] = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const leg = graph.path(nodes[i], nodes[i + 1]).map((id) => graph.position.get(id)!);
    line.push(...(i === 0 ? leg : leg.slice(1)));
  }
  if (haversineKm(line.at(-1)!, POINT_LENANA) > 0.03) line.push(POINT_LENANA);

  const km = [0];
  for (let i = 1; i < line.length; i++) km.push(km[i - 1] + haversineKm(line[i - 1], line[i]));
  const ele = line.map((point) => elevationAt(heights, meta, point));

  const stops = spec.stops.map((stop): Stop => {
    const point = locate(stop);
    let nearest = 0;
    let nearestKm = Infinity;
    line.forEach((candidate, i) => {
      const d = haversineKm(candidate, point);
      if (d < nearestKm) [nearest, nearestKm] = [i, d];
    });
    return {
      name: stop.name,
      km: +km[nearest].toFixed(2),
      ele: stop.ele ?? Math.round(ele[nearest]),
      source: stop.source ?? "grid",
      grid: Math.round(ele[nearest]),
      offKm: +nearestKm.toFixed(2),
    };
  });

  const total = km.at(-1)!;

  // Climbing: every rise along the profile once it is corrected to the surveyed stops, so
  // that the figure agrees with the altitudes the page shows. The profile is smoothed over
  // 350 m so noise in the grid is not counted as climbing; the window narrows towards each
  // end, which leaves the two ends where they are.
  const step = 0.05;
  const corrected: number[] = [];
  for (let n = 0, i = 0; n * step < total; n++) {
    const d = n * step;
    while (i < km.length - 2 && km[i + 1] < d) i++;
    const t = (d - km[i]) / (km[i + 1] - km[i] || 1);
    corrected.push(ele[i] * (1 - t) + ele[i + 1] * t + correctionAt({ stops }, d));
  }
  corrected.push(ele.at(-1)! + correctionAt({ stops }, total));
  const smooth = corrected.map((_, i) => {
    const reach = Math.min(3, i, corrected.length - 1 - i);
    const window = corrected.slice(i - reach, i + reach + 1);
    return window.reduce((sum, value) => sum + value, 0) / window.length;
  });
  let ascent = 0;
  for (let i = 1; i < smooth.length; i++) ascent += Math.max(0, smooth[i] - smooth[i - 1]);

  // The grid height every 100 m along the line, for the elevation profile.
  const heightsAlong: number[] = [];
  for (let n = 0, i = 0; n * PROFILE_STEP_KM < total; n++) {
    const d = n * PROFILE_STEP_KM;
    while (i < km.length - 2 && km[i + 1] < d) i++;
    const t = (d - km[i]) / (km[i + 1] - km[i] || 1);
    heightsAlong.push(Math.round(ele[i] * (1 - t) + ele[i + 1] * t));
  }
  heightsAlong.push(Math.round(ele.at(-1)!));

  const kept = simplify(line, 0.006);
  return {
    id: spec.id,
    name: spec.name,
    relation: spec.relation,
    lengthKm: +km.at(-1)!.toFixed(3),
    ascentM: Math.round(ascent),
    stops,
    // Metres on the elevation grid every PROFILE_STEP_KM, the last value at the summit.
    profile: heightsAlong,
    // [longitude, latitude, metres on the elevation grid, kilometres from the start]
    points: kept.map((i) => [
      +line[i][0].toFixed(5),
      +line[i][1].toFixed(5),
      Math.round(ele[i]),
      +km[i].toFixed(3),
    ]),
  };
});

// Contour lines for the still map shown before (or instead of) the 3D view.
const coarse = 192;
const values = new Float64Array(coarse * coarse);
const block = Math.floor(SIZE / coarse);
for (let row = 0; row < coarse; row++) {
  for (let col = 0; col < coarse; col++) {
    let sum = 0;
    for (let y = 0; y < block; y++) {
      for (let x = 0; x < block; x++) sum += heights[(row * block + y) * SIZE + col * block + x];
    }
    values[row * coarse + col] = sum / (block * block);
  }
}
const levels: number[] = [];
for (let level = Math.ceil(meta.min / 250) * 250; level < meta.max; level += 250) levels.push(level);
const scale = 1000 / coarse;
// Rings as one SVG path on a 0 to 1000 square; holes come out right with fill-rule evenodd.
const trace = (thresholds: number[]) =>
  contours()
    .size([coarse, coarse])
    .thresholds(thresholds)(Array.from(values))
    .map((shape) => ({
      elevation: shape.value,
      d: shape.coordinates
        .flat()
        .filter((ring) => ring.length > 8)
        .map(
          (ring) =>
            `M${ring.map(([x, y]) => `${Math.round(x * scale)} ${Math.round(y * scale)}`).join("L")}Z`,
        )
        .join(""),
    }));
const contourLines = trace(levels);
// The ground above each vegetation boundary, to tint the still map like the 3D one.
const zoneShapes = trace(ZONES.slice(1).map((zone) => zone.from));

const write = (name: string, value: unknown) =>
  writeFile(new URL(`src/data/${name}`, root), `${JSON.stringify(value)}\n`);
await mkdir(new URL("src/data/", root), { recursive: true });
await write("terrain.json", meta);
await write("routes.json", routes);
await write(
  "places.json",
  places.sort((a, b) => b.ele - a.ele),
);
await write("contours.json", { lines: contourLines, zones: zoneShapes });

console.log(
  `terrain ${SIZE}x${SIZE}, ${meta.min} to ${meta.max} m, ${(terrainFile.length / 1024).toFixed(0)} KiB gzipped`,
);
for (const route of routes) {
  console.log(
    `${route.name}: ${route.lengthKm.toFixed(1)} km, ${route.ascentM} m of ascent, ${route.points.length} points`,
  );
  for (const stop of route.stops) {
    console.log(
      `  ${stop.name.padEnd(18)} km ${String(stop.km).padStart(5)}  ${stop.ele} m (${stop.source}), ` +
        `grid ${stop.grid} m, ${stop.offKm} km off the line`,
    );
  }
}
console.log(`${places.length} places, ${contourLines.length} contour levels`);
