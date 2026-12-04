import { altitudeAt, PROFILE_STEP_KM, type Route } from "./route.ts";
import { PROFILE_CEILING, PROFILE_FLOOR } from "./view.ts";

/** Height of an altitude on an elevation profile, as a percentage from the top. */
export const profileY = (altitude: number) =>
  (1 - (altitude - PROFILE_FLOOR) / (PROFILE_CEILING - PROFILE_FLOOR)) * 100;

/**
 * A route's elevation profile as an SVG path on a 1000 by 100 box. `widthKm`
 * is the distance the full width stands for, so routes can share one scale.
 */
export function profilePath(route: Route, widthKm = route.lengthKm): string {
  const last = route.profile.length - 1;
  return route.profile
    .map((_, i) => {
      const km = i === last ? route.lengthKm : i * PROFILE_STEP_KM;
      const x = (km / widthKm) * 1000;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${profileY(altitudeAt(route, km)).toFixed(2)}`;
    })
    .join("");
}
