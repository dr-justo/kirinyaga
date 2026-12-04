import type { LonLat } from "./geo.ts";

/** Where a stop's altitude comes from: a published survey figure, or the elevation grid. */
export type AltitudeSource = "mck" | "ewp" | "grid";

export interface Stop {
  name: string;
  /** Kilometres from the start of the route. */
  km: number;
  /** Metres, from `source`. */
  ele: number;
  source: AltitudeSource;
  /** Metres on the elevation grid at the same spot. */
  grid: number;
  /** How far the named place sits from the route line, in kilometres. */
  offKm: number;
}

export interface Route {
  id: string;
  name: string;
  /** The OpenStreetMap hiking relation the line follows. */
  relation: number;
  lengthKm: number;
  /** Metres climbed: every rise along the corrected profile, the descents not taken off. */
  ascentM: number;
  stops: Stop[];
  /** Metres on the elevation grid every PROFILE_STEP_KM; the last value is at the summit. */
  profile: number[];
  /** [longitude, latitude, metres on the elevation grid, kilometres from the start] */
  points: [lon: number, lat: number, grid: number, km: number][];
}

export const PROFILE_STEP_KM = 0.1;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Height of the elevation grid under the route, `km` from its start. */
export function gridHeightAt(route: Route, km: number): number {
  const { profile, lengthKm } = route;
  const last = profile.length - 1;
  const d = clamp(km, 0, lengthKm);
  const i = Math.min(Math.floor(d / PROFILE_STEP_KM), last - 1);
  const from = i * PROFILE_STEP_KM;
  // Every sample is one step apart except the last, which sits at the summit.
  const to = i === last - 1 ? lengthKm : from + PROFILE_STEP_KM;
  const t = to > from ? (d - from) / (to - from) : 1;
  return profile[i] + (profile[i + 1] - profile[i]) * t;
}

/**
 * The gap between the surveyed altitude and the elevation grid, `km` along the
 * route. It is known at every stop with a published figure, carried in a
 * straight line between them, and held level beyond the first and last.
 */
export function correctionAt(route: Pick<Route, "stops">, km: number): number {
  const anchors = route.stops.filter((stop) => stop.source !== "grid");
  if (anchors.length === 0) return 0;
  if (km <= anchors[0].km) return anchors[0].ele - anchors[0].grid;
  for (let i = 1; i < anchors.length; i++) {
    const before = anchors[i - 1];
    const after = anchors[i];
    if (km <= after.km) {
      const t = (km - before.km) / (after.km - before.km || 1);
      return before.ele - before.grid + (after.ele - after.grid - (before.ele - before.grid)) * t;
    }
  }
  const last = anchors[anchors.length - 1];
  return last.ele - last.grid;
}

/** Altitude `km` along the route: the elevation grid, corrected to the surveyed stops. */
export function altitudeAt(route: Route, km: number): number {
  return gridHeightAt(route, km) + correctionAt(route, km);
}

/** Longitude and latitude `km` along the route. */
export function pointAt(route: Route, km: number): LonLat {
  const { points } = route;
  const d = clamp(km, 0, points[points.length - 1][3]);
  let low = 0;
  let high = points.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (points[middle][3] <= d) low = middle;
    else high = middle;
  }
  const a = points[low];
  const b = points[high];
  const t = b[3] > a[3] ? (d - a[3]) / (b[3] - a[3]) : 0;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Index of the last stop at or before `km`. */
export function stopIndexAt(route: Route, km: number): number {
  let index = 0;
  for (let i = 0; i < route.stops.length; i++) {
    if (route.stops[i].km <= km + 1e-6) index = i;
  }
  return index;
}

/**
 * Maps a scroll position to a distance along the route. `anchors` are the
 * scroll positions at which each stop is centred on screen, in route order, so
 * the walk reaches a stop exactly when its card does.
 */
export function kmAtScroll(route: Route, anchors: number[], scroll: number): number {
  const { stops } = route;
  if (anchors.length !== stops.length || anchors.length === 0) return 0;
  if (scroll <= anchors[0]) return stops[0].km;
  for (let i = 1; i < anchors.length; i++) {
    if (scroll <= anchors[i]) {
      const t = (scroll - anchors[i - 1]) / (anchors[i] - anchors[i - 1] || 1);
      return stops[i - 1].km + (stops[i].km - stops[i - 1].km) * t;
    }
  }
  return stops[stops.length - 1].km;
}
