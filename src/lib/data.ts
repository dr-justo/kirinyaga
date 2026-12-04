import placesJson from "../data/places.json";
import routesJson from "../data/routes.json";
import terrainJson from "../data/terrain.json";
import type { Route } from "./route.ts";
import type { TerrainMeta } from "./terrain.ts";

export interface Place {
  name: string;
  kind: "peak" | "hut" | "camp" | "gate" | "tarn" | "col" | "glacier";
  lon: number;
  lat: number;
  /** Metres: surveyed when OpenStreetMap records it, otherwise read off the elevation grid. */
  ele: number;
  surveyed: boolean;
}

export const ROUTES = routesJson as unknown as Route[];
export const PLACES = placesJson as Place[];
export const TERRAIN = terrainJson as TerrainMeta;

/** Side of the mapped square, in kilometres. */
export const AREA_KM = ((TERRAIN.north - TERRAIN.south) * Math.PI * 6371.0088) / 180;

export const place = (name: string) => PLACES.find((candidate) => candidate.name === name)!;
