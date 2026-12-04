/**
 * The altitude belts of Mount Kenya, with the boundaries the IUCN and UNEP-WCMC
 * World Heritage datasheet gives. On the ground they shift with slope and
 * rainfall; these are the figures for drawing, not for botany.
 */
export interface Zone {
  id: "forest" | "heath" | "moorland" | "alpine" | "nival";
  name: string;
  /** Lower edge in metres. */
  from: number;
  /** Upper edge in metres. */
  to: number;
}

export const ZONES: Zone[] = [
  { id: "forest", name: "Montane forest", from: 0, to: 3200 },
  { id: "heath", name: "Heath", from: 3200, to: 3500 },
  { id: "moorland", name: "Tussock moorland", from: 3500, to: 3800 },
  { id: "alpine", name: "Upper alpine", from: 3800, to: 4500 },
  { id: "nival", name: "Rock and ice", from: 4500, to: Infinity },
];

export function zoneAt(metres: number): Zone {
  return ZONES.find((zone) => metres < zone.to) ?? ZONES[ZONES.length - 1];
}
