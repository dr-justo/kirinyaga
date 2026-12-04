import { describe, expect, it } from "vitest";

import { degreesMinutes, kilometres, metres } from "../src/lib/format.ts";
import { haversineKm, latToTileY, lonToTileX, sizeKm, toUnit } from "../src/lib/geo.ts";
import { profilePath, profileY } from "../src/lib/profile.ts";
import {
  altitudeAt,
  correctionAt,
  gridHeightAt,
  kmAtScroll,
  pointAt,
  type Route,
  stopIndexAt,
} from "../src/lib/route.ts";
import { decodeTerrain, elevationAt, encodeTerrain, sampleGrid } from "../src/lib/terrain.ts";
import { PROFILE_CEILING, PROFILE_FLOOR } from "../src/lib/view.ts";
import { zoneAt, ZONES } from "../src/lib/zones.ts";

describe("geo", () => {
  it("measures a degree of longitude on the equator", () => {
    expect(haversineKm([0, 0], [1, 0])).toBeCloseTo(111.195, 2);
  });

  it("measures nothing between a point and itself", () => {
    expect(haversineKm([37.3, -0.15], [37.3, -0.15])).toBe(0);
  });

  it("puts the north-west corner at 0,0 and the south-east at 1,1", () => {
    const bounds = { west: 37, east: 38, south: -1, north: 0 };
    expect(toUnit(bounds, [37, 0])).toEqual([0, 0]);
    expect(toUnit(bounds, [38, -1])).toEqual([1, 1]);
    expect(toUnit(bounds, [37.25, -0.5])).toEqual([0.25, 0.5]);
  });

  it("sizes a square degree on the equator", () => {
    const [width, height] = sizeKm({ west: 0, east: 1, south: -0.5, north: 0.5 });
    expect(width).toBeCloseTo(111.195, 2);
    expect(height).toBeCloseTo(111.195, 2);
  });

  it("finds the tile under the origin", () => {
    expect(lonToTileX(0, 1)).toBe(1);
    expect(latToTileY(0, 1)).toBe(1);
    expect(lonToTileX(-180, 3)).toBe(0);
  });
});

describe("terrain", () => {
  const size = 3;
  const heights = Uint16Array.from([100, 110, 130, 100, 100, 100, 2000, 1500, 1000]);

  it("unpacks to the heights it packed", () => {
    expect(decodeTerrain(encodeTerrain(heights, size), size)).toEqual(heights);
  });

  it("survives the full range of heights and the steepest steps", () => {
    const harsh = Uint16Array.from([0, 65535, 0, 65535, 0, 65535, 9000, 1, 5199]);
    expect(decodeTerrain(encodeTerrain(harsh, size), size)).toEqual(harsh);
  });

  it("packs level ground and even slopes as zeros", () => {
    const slope = Uint16Array.from([0, 10, 20, 5, 15, 25, 10, 20, 30]);
    const packed = Array.from(encodeTerrain(slope, size));
    // Only the first row and column carry anything: the rest is where its neighbours said.
    expect(packed.filter((byte) => byte !== 0).length).toBe(4);
  });

  it("reads samples and the ground between them", () => {
    expect(sampleGrid(heights, size, 1, 0)).toBe(110);
    expect(sampleGrid(heights, size, 0.5, 0)).toBe(105);
    expect(sampleGrid(heights, size, 2, 2)).toBe(1000);
    expect(sampleGrid(heights, size, 0, 1.5)).toBe(1050);
  });

  it("holds the edge value outside the grid", () => {
    expect(sampleGrid(heights, size, -4, -4)).toBe(100);
    expect(sampleGrid(heights, size, 9, 9)).toBe(1000);
  });

  it("reads an elevation by longitude and latitude", () => {
    const meta = { west: 0, east: 2, south: -2, north: 0, size, min: 100, max: 2000 };
    expect(elevationAt(heights, meta, [1, 0])).toBe(110);
    expect(elevationAt(heights, meta, [0, -2])).toBe(2000);
  });
});

describe("zones", () => {
  it("covers every altitude without a gap", () => {
    ZONES.slice(1).forEach((zone, i) => expect(zone.from).toBe(ZONES[i].to));
    expect(ZONES[0].from).toBe(0);
    expect(ZONES[ZONES.length - 1].to).toBe(Infinity);
  });

  it("gives a boundary to the belt above it", () => {
    expect(zoneAt(3199).id).toBe("forest");
    expect(zoneAt(3200).id).toBe("heath");
    expect(zoneAt(3500).id).toBe("moorland");
    expect(zoneAt(3800).id).toBe("alpine");
    expect(zoneAt(4500).id).toBe("nival");
    expect(zoneAt(5199).id).toBe("nival");
  });
});

describe("format", () => {
  it("writes metres with a thousands separator", () => {
    expect(metres(4985)).toBe("4,985");
    expect(metres(4984.6)).toBe("4,985");
    expect(metres(950)).toBe("950");
  });

  it("writes kilometres to one place", () => {
    expect(kilometres(24.544)).toBe("24.5");
    expect(kilometres(0)).toBe("0.0");
  });

  it("writes degrees and minutes with a hemisphere", () => {
    expect(degreesMinutes(-0.1527, "N", "S")).toBe("0°09′S");
    expect(degreesMinutes(37.3092, "E", "W")).toBe("37°19′E");
    expect(degreesMinutes(0.9999, "N", "S")).toBe("1°00′N");
  });
});

/** A straight two-kilometre climb north along a meridian, with a stop at each end and one between. */
const route: Route = {
  id: "test",
  name: "Test",
  relation: 0,
  lengthKm: 0.25,
  ascentM: 250,
  stops: [
    { name: "Gate", km: 0, ele: 1010, source: "mck", grid: 1000, offKm: 0 },
    { name: "Tarn", km: 0.1, ele: 1100, source: "grid", grid: 1100, offKm: 0 },
    { name: "Top", km: 0.25, ele: 1300, source: "mck", grid: 1250, offKm: 0 },
  ],
  // Every 0.1 km, then the summit at 0.25 km.
  profile: [1000, 1100, 1200, 1250],
  points: [
    [37, 0, 1000, 0],
    [37, 0.001, 1100, 0.1],
    [37, 0.0025, 1250, 0.25],
  ],
};

describe("route", () => {
  it("reads the grid profile between samples", () => {
    expect(gridHeightAt(route, 0)).toBe(1000);
    expect(gridHeightAt(route, 0.05)).toBe(1050);
    expect(gridHeightAt(route, 0.2)).toBe(1200);
  });

  it("treats the last, shorter step as ending on the summit", () => {
    expect(gridHeightAt(route, 0.225)).toBe(1225);
    expect(gridHeightAt(route, 0.25)).toBe(1250);
  });

  it("holds the ends beyond the route", () => {
    expect(gridHeightAt(route, -1)).toBe(1000);
    expect(gridHeightAt(route, 9)).toBe(1250);
  });

  it("carries the survey correction in a straight line between surveyed stops", () => {
    expect(correctionAt(route, 0)).toBe(10);
    expect(correctionAt(route, 0.25)).toBe(50);
    expect(correctionAt(route, 0.125)).toBe(30);
    expect(correctionAt(route, -1)).toBe(10);
    expect(correctionAt(route, 9)).toBe(50);
  });

  it("makes no correction when nothing is surveyed", () => {
    const unsurveyed = { ...route, stops: route.stops.map((stop) => ({ ...stop, source: "grid" as const })) };
    expect(correctionAt(unsurveyed, 0.1)).toBe(0);
  });

  it("shows the surveyed altitude at a surveyed stop", () => {
    expect(altitudeAt(route, 0)).toBe(1010);
    expect(altitudeAt(route, 0.25)).toBe(1300);
  });

  it("finds a position along the line", () => {
    expect(pointAt(route, 0)).toEqual([37, 0]);
    expect(pointAt(route, 0.05)[1]).toBeCloseTo(0.0005, 10);
    expect(pointAt(route, 0.25)).toEqual([37, 0.0025]);
    expect(pointAt(route, 9)).toEqual([37, 0.0025]);
  });

  it("names the last stop passed", () => {
    expect(stopIndexAt(route, 0)).toBe(0);
    expect(stopIndexAt(route, 0.09)).toBe(0);
    expect(stopIndexAt(route, 0.1)).toBe(1);
    expect(stopIndexAt(route, 0.25)).toBe(2);
  });

  it("reaches each stop as its card reaches the middle of the screen", () => {
    const anchors = [1000, 2000, 5000];
    expect(kmAtScroll(route, anchors, 0)).toBe(0);
    expect(kmAtScroll(route, anchors, 1000)).toBe(0);
    expect(kmAtScroll(route, anchors, 1500)).toBeCloseTo(0.05, 10);
    expect(kmAtScroll(route, anchors, 2000)).toBe(0.1);
    expect(kmAtScroll(route, anchors, 3500)).toBeCloseTo(0.175, 10);
    expect(kmAtScroll(route, anchors, 9000)).toBe(0.25);
  });

  it("stays at the start until every card has been measured", () => {
    expect(kmAtScroll(route, [], 500)).toBe(0);
    expect(kmAtScroll(route, [1000], 500)).toBe(0);
  });
});

describe("profile", () => {
  it("puts the ceiling at the top of the chart and the floor at the bottom", () => {
    expect(profileY(PROFILE_CEILING)).toBe(0);
    expect(profileY(PROFILE_FLOOR)).toBe(100);
  });

  it("draws a route across the full width, or its share of a longer one", () => {
    expect(profilePath(route).startsWith("M0.0 ")).toBe(true);
    expect(profilePath(route)).toContain("L1000.0 ");
    expect(profilePath(route, 0.5)).toContain("L500.0 ");
    expect(profilePath(route, 0.5)).not.toContain("L1000.0 ");
  });
});
