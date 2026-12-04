// The elevation grid: how it is packed for the browser, and how it is read.

import { type Bounds, type LonLat, toUnit } from "./geo.ts";

export interface TerrainMeta extends Bounds {
  /** The grid is `size` by `size` samples, north-west first, row by row. */
  size: number;
  /** Lowest and highest elevation in the grid, in metres. */
  min: number;
  max: number;
}

/**
 * Packs the grid for the browser. Each sample is stored as its difference from
 * the plane through its west, north and north-west neighbours, which on real
 * ground is a small number either side of zero. Those are folded onto the
 * positive side and written low bytes first, then high bytes, so that the high
 * half is almost all zeros. Gzip then takes the file to under a quarter of the
 * size of the bare heights.
 */
export function encodeTerrain(heights: Uint16Array, size: number): Uint8Array {
  const count = size * size;
  const packed = new Uint8Array(count * 2);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const index = row * size + col;
      // Kept to 16 bits: the arithmetic wraps, and unpacking wraps it back.
      const residual = ((heights[index] - predict(heights, size, row, col)) << 16) >> 16;
      const folded = ((residual << 1) ^ (residual >> 15)) & 0xffff;
      packed[index] = folded & 0xff;
      packed[count + index] = folded >> 8;
    }
  }
  return packed;
}

export function decodeTerrain(packed: Uint8Array, size: number): Uint16Array {
  const count = size * size;
  const heights = new Uint16Array(count);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const index = row * size + col;
      const folded = packed[index] | (packed[count + index] << 8);
      const residual = (folded >>> 1) ^ -(folded & 1);
      heights[index] = predict(heights, size, row, col) + residual;
    }
  }
  return heights;
}

/** The height a sample would have if the ground carried on as its neighbours suggest. */
function predict(heights: Uint16Array, size: number, row: number, col: number): number {
  const index = row * size + col;
  const west = col > 0 ? heights[index - 1] : 0;
  const north = row > 0 ? heights[index - size] : 0;
  const northWest = row > 0 && col > 0 ? heights[index - size - 1] : 0;
  return west + north - northWest;
}

/** Elevation in metres at grid position (x, y), which may fall between samples. */
export function sampleGrid(heights: Uint16Array, size: number, x: number, y: number): number {
  const cx = Math.min(size - 1, Math.max(0, x));
  const cy = Math.min(size - 1, Math.max(0, y));
  const x0 = Math.min(size - 2, Math.floor(cx));
  const y0 = Math.min(size - 2, Math.floor(cy));
  const tx = cx - x0;
  const ty = cy - y0;
  const at = (col: number, row: number) => heights[row * size + col];
  const north = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
  const south = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
  return north * (1 - ty) + south * ty;
}

/** Elevation in metres at a longitude and latitude inside the grid. */
export function elevationAt(heights: Uint16Array, meta: TerrainMeta, point: LonLat): number {
  const [u, v] = toUnit(meta, point);
  return sampleGrid(heights, meta.size, u * (meta.size - 1), v * (meta.size - 1));
}
