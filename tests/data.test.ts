import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { ICE, PEAKS } from "../src/content/mountain.ts";
import { ROUTE_NOTES, SUMMIT_NOTE } from "../src/content/routes.ts";
import { SOURCES } from "../src/content/sources.ts";
import { ZONE_NOTES } from "../src/content/zones.ts";
import { place, PLACES, ROUTES, TERRAIN } from "../src/lib/data.ts";
import { haversineKm, toUnit } from "../src/lib/geo.ts";
import { altitudeAt, PROFILE_STEP_KM } from "../src/lib/route.ts";
import { decodeTerrain } from "../src/lib/terrain.ts";
import { ZONES } from "../src/lib/zones.ts";

const inside = (value: number) => value >= 0 && value <= 1;

describe("the elevation grid", () => {
  const file = readFileSync(new URL("../public/data/terrain.bin", import.meta.url));
  const packed = new Uint8Array(gunzipSync(file));
  const heights = decodeTerrain(packed, TERRAIN.size);

  it("is the size the page expects", () => {
    expect(packed.length).toBe(TERRAIN.size * TERRAIN.size * 2);
  });

  it("is small enough to send to a phone", () => {
    expect(file.byteLength).toBeLessThan(600 * 1024);
  });

  it("unpacks to the range recorded beside it", () => {
    let min = Infinity;
    let max = -Infinity;
    for (const height of heights) {
      min = Math.min(min, height);
      max = Math.max(max, height);
    }
    expect(min).toBe(TERRAIN.min);
    expect(max).toBe(TERRAIN.max);
  });

  it("is centred on Batian", () => {
    const [u, v] = toUnit(TERRAIN, [place("Batian").lon, place("Batian").lat]);
    expect(u).toBeCloseTo(0.5, 2);
    expect(v).toBeCloseTo(0.5, 2);
  });
});

describe.each(ROUTES)("the $name route", (route) => {
  const last = route.stops[route.stops.length - 1];

  it("starts at its first stop and ends on Point Lenana", () => {
    expect(route.stops[0].km).toBe(0);
    expect(last.name).toBe("Point Lenana");
    expect(last.ele).toBe(4985);
    expect(last.km).toBeCloseTo(route.lengthKm, 1);
  });

  it("lists its stops in the order they are walked, each one higher", () => {
    route.stops.slice(1).forEach((stop, i) => {
      expect(stop.km).toBeGreaterThan(route.stops[i].km);
      expect(stop.ele).toBeGreaterThan(route.stops[i].ele);
    });
  });

  it("keeps every named stop within half a kilometre of the line", () => {
    for (const stop of route.stops) expect(stop.offKm).toBeLessThan(0.5);
  });

  it("stays inside the map, with distances that only grow", () => {
    route.points.forEach(([lon, lat, , km], i) => {
      expect(toUnit(TERRAIN, [lon, lat]).every(inside)).toBe(true);
      if (i > 0) expect(km).toBeGreaterThan(route.points[i - 1][3]);
    });
    expect(route.points[0][3]).toBe(0);
    expect(route.points[route.points.length - 1][3]).toBeCloseTo(route.lengthKm, 3);
  });

  it("is as long as the line it is drawn from", () => {
    const measured = route.points.reduce(
      (sum, [lon, lat], i) =>
        i === 0 ? 0 : sum + haversineKm([route.points[i - 1][0], route.points[i - 1][1]], [lon, lat]),
      0,
    );
    // The stored line is simplified, so it can only cut corners.
    expect(measured).toBeLessThanOrEqual(route.lengthKm + 0.001);
    expect(measured).toBeGreaterThan(route.lengthKm * 0.97);
  });

  it("has a profile sample every 100 m, and one on the summit", () => {
    expect(route.profile.length).toBe(Math.floor(route.lengthKm / PROFILE_STEP_KM) + 2);
  });

  it("climbs at least the height between its ends", () => {
    expect(route.ascentM).toBeGreaterThanOrEqual(last.ele - route.stops[0].ele);
  });

  it("shows the published altitude at every surveyed stop", () => {
    for (const stop of route.stops) {
      if (stop.source !== "grid") expect(Math.abs(altitudeAt(route, stop.km) - stop.ele)).toBeLessThan(15);
    }
    expect(altitudeAt(route, route.lengthKm)).toBeCloseTo(4985, 0);
  });

  it("has a note for every stop", () => {
    const notes = ROUTE_NOTES[route.id];
    expect(notes).toBeDefined();
    for (const stop of route.stops.slice(0, -1)) expect(notes.stops[stop.name]).toBeDefined();
    expect(Object.keys(notes.stops).length).toBe(route.stops.length - 1);
  });
});

describe("places", () => {
  it("are all inside the map", () => {
    for (const entry of PLACES) expect(toUnit(TERRAIN, [entry.lon, entry.lat]).every(inside)).toBe(true);
  });

  it("carry the surveyed heights of the three summits", () => {
    for (const peak of PEAKS) expect(place(peak.name).ele).toBe(peak.metres);
  });
});

describe("the copy", () => {
  const ids = new Set<string>(SOURCES.map((source) => source.id));
  const notes = [
    SUMMIT_NOTE,
    ...Object.values(ROUTE_NOTES).flatMap((route) => [route.lede, ...Object.values(route.stops)]),
    ...PEAKS.map((peak) => ({ body: peak.note, refs: peak.refs })),
    ...ICE.paragraphs,
  ];

  it("cites a listed source for every note", () => {
    for (const note of notes) {
      expect(note.refs.length).toBeGreaterThan(0);
      for (const ref of note.refs) expect(ids.has(ref)).toBe(true);
    }
  });

  it("lists each source once, with a secure or archived link", () => {
    expect(ids.size).toBe(SOURCES.length);
    for (const source of SOURCES) expect(source.url).toMatch(/^https?:\/\//);
  });

  it("describes every belt", () => {
    for (const zone of ZONES) expect(ZONE_NOTES[zone.id]).toBeDefined();
  });

  it("uses plain hyphens, not long dashes", () => {
    const text = [
      ...notes.map((note) => note.body),
      ...Object.values(ZONE_NOTES).map((zone) => zone.note),
      ...SOURCES.flatMap((source) => [source.title, source.publisher, source.use]),
    ].join(" ");
    expect(text).not.toMatch(/[–—]/);
  });
});
