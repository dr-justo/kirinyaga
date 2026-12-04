// Small geographic helpers shared by the site and the data pipeline.

export type LonLat = readonly [lon: number, lat: number];

export const EARTH_RADIUS_KM = 6371.0088;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle distance between two points, in kilometres. */
export function haversineKm(a: LonLat, b: LonLat): number {
  const dLat = radians(b[1] - a[1]);
  const dLon = radians(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(radians(a[1])) * Math.cos(radians(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** Fractional Web Mercator tile coordinates, as used by slippy-map tiles. */
export const lonToTileX = (lon: number, zoom: number) => ((lon + 180) / 360) * 2 ** zoom;

export function latToTileY(lat: number, zoom: number): number {
  const phi = radians(lat);
  return ((1 - Math.asinh(Math.tan(phi)) / Math.PI) / 2) * 2 ** zoom;
}

/** A rectangle of the earth, in degrees. */
export interface Bounds {
  west: number;
  east: number;
  south: number;
  north: number;
}

/** Where a point sits inside the bounds: 0,0 is the north-west corner, 1,1 the south-east. */
export function toUnit(bounds: Bounds, [lon, lat]: LonLat): [u: number, v: number] {
  return [
    (lon - bounds.west) / (bounds.east - bounds.west),
    (bounds.north - lat) / (bounds.north - bounds.south),
  ];
}

/** Width and height of the bounds on the ground, in kilometres, measured through its centre. */
export function sizeKm(bounds: Bounds): [width: number, height: number] {
  const midLat = (bounds.north + bounds.south) / 2;
  const midLon = (bounds.west + bounds.east) / 2;
  return [
    haversineKm([bounds.west, midLat], [bounds.east, midLat]),
    haversineKm([midLon, bounds.south], [midLon, bounds.north]),
  ];
}
