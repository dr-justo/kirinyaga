import { AREA_KM, TERRAIN } from "../lib/data.ts";
import { type LonLat, toUnit } from "../lib/geo.ts";
import { pointAt, type Route } from "../lib/route.ts";
import { sampleGrid } from "../lib/terrain.ts";
import { EXAGGERATION } from "../lib/view.ts";

/**
 * The ground as the 3D view draws it. World units are kilometres: x runs east,
 * z south and y up, with the origin at the centre of the map on the level of
 * its lowest point. Heights are stretched by EXAGGERATION.
 *
 * The mesh has fewer vertices than the elevation grid has samples, and is flat
 * between them, so anything laid on the ground (a route, a label, the camera's
 * floor) has to ask this for the height of the mesh, not of the grid.
 */
export interface Surface {
  /** Side of the map in kilometres. */
  size: number;
  /** Vertices along each side of the mesh. */
  resolution: number;
  /** Height of every mesh vertex, row by row from the north-west corner. */
  vertexY: Float32Array;
  /** World height of an altitude in metres. */
  y(metres: number): number;
  /** World height of the mesh under a point. */
  heightAt(x: number, z: number): number;
  toWorld(point: LonLat): [x: number, z: number];
}

export function createSurface(heights: Uint16Array, resolution: number): Surface {
  const size = AREA_KM;
  const y = (metres: number) => ((metres - TERRAIN.min) * EXAGGERATION) / 1000;
  const last = resolution - 1;
  const vertexY = new Float32Array(resolution * resolution);
  for (let row = 0; row < resolution; row++) {
    for (let col = 0; col < resolution; col++) {
      const metres = sampleGrid(
        heights,
        TERRAIN.size,
        (col / last) * (TERRAIN.size - 1),
        (row / last) * (TERRAIN.size - 1),
      );
      vertexY[row * resolution + col] = y(metres);
    }
  }

  const heightAt = (x: number, z: number) => {
    const gx = Math.min(last - 1e-6, Math.max(0, (x / size + 0.5) * last));
    const gz = Math.min(last - 1e-6, Math.max(0, (z / size + 0.5) * last));
    const col = Math.floor(gx);
    const row = Math.floor(gz);
    const fx = gx - col;
    const fz = gz - row;
    const a = vertexY[row * resolution + col];
    const b = vertexY[row * resolution + col + 1];
    const c = vertexY[(row + 1) * resolution + col];
    const d = vertexY[(row + 1) * resolution + col + 1];
    // Each cell is two triangles split along the b-c diagonal, as in terrain.ts.
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  };

  const toWorld = (point: LonLat): [number, number] => {
    const [u, v] = toUnit(TERRAIN, point);
    return [(u - 0.5) * size, (v - 0.5) * size];
  };

  return { size, resolution, vertexY, y, heightAt, toWorld };
}

/** A route laid on the surface: one vertex every `STEP_KM` along it. */
export interface Trail {
  route: Route;
  /** x, y, z for each vertex. */
  positions: Float32Array;
  count: number;
  /** Smoothed direction of travel at each vertex, as a unit vector (x, z). */
  heading: Float32Array;
  /** Position at a distance along the route. */
  at(km: number, out: Float32Array | number[]): void;
  /** Direction of travel at a distance along the route. */
  headingAt(km: number): [x: number, z: number];
}

export const STEP_KM = 0.03;
/** How far above the ground a route is drawn, so it never dips under the mesh. */
const LIFT = 0.02;

export function createTrail(route: Route, surface: Surface): Trail {
  const count = Math.ceil(route.lengthKm / STEP_KM) + 1;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const [x, z] = surface.toWorld(pointAt(route, Math.min(route.lengthKm, i * STEP_KM)));
    positions[i * 3] = x;
    positions[i * 3 + 1] = surface.heightAt(x, z) + LIFT;
    positions[i * 3 + 2] = z;
  }

  // The path switches back on itself; the camera should follow where it is going
  // over the next kilometre or two, not each bend.
  const window = Math.round(1.4 / STEP_KM);
  const smooth = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const from = Math.max(0, i - window);
    const to = Math.min(count - 1, i + window);
    let x = 0;
    let z = 0;
    for (let j = from; j <= to; j++) {
      x += positions[j * 3];
      z += positions[j * 3 + 2];
    }
    smooth[i * 2] = x / (to - from + 1);
    smooth[i * 2 + 1] = z / (to - from + 1);
  }
  const reach = Math.round(0.9 / STEP_KM);
  const heading = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const from = Math.max(0, i - reach);
    const to = Math.min(count - 1, i + reach);
    const dx = smooth[to * 2] - smooth[from * 2];
    const dz = smooth[to * 2 + 1] - smooth[from * 2 + 1];
    const length = Math.hypot(dx, dz) || 1;
    heading[i * 2] = dx / length;
    heading[i * 2 + 1] = dz / length;
  }

  const locate = (km: number) => {
    const f = Math.min(count - 1, Math.max(0, km / STEP_KM));
    const i = Math.min(count - 2, Math.floor(f));
    return [i, f - i] as const;
  };

  return {
    route,
    positions,
    count,
    heading,
    at(km, out) {
      const [i, t] = locate(km);
      for (let axis = 0; axis < 3; axis++) {
        out[axis] = positions[i * 3 + axis] + (positions[(i + 1) * 3 + axis] - positions[i * 3 + axis]) * t;
      }
    },
    headingAt(km) {
      const [i, t] = locate(km);
      const x = heading[i * 2] + (heading[(i + 1) * 2] - heading[i * 2]) * t;
      const z = heading[i * 2 + 1] + (heading[(i + 1) * 2 + 1] - heading[i * 2 + 1]) * t;
      const length = Math.hypot(x, z) || 1;
      return [x / length, z / length];
    },
  };
}

/** Whether the ground blocks the straight line between two points. */
export function blocked(
  surface: Surface,
  from: ArrayLike<number>,
  to: ArrayLike<number>,
  clearance = 0.03,
): boolean {
  const steps = 14;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = from[0] + (to[0] - from[0]) * t;
    const y = from[1] + (to[1] - from[1]) * t;
    const z = from[2] + (to[2] - from[2]) * t;
    if (surface.heightAt(x, z) > y + clearance * (1 - t)) return true;
  }
  return false;
}
