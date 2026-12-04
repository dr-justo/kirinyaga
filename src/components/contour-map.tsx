import contours from "@/data/contours.json";
import { PALETTE } from "@/lib/palette";
import { ZONES } from "@/lib/zones";

/**
 * The mountain in plan: contour lines every 250 m over the vegetation belts.
 * It is what the page shows first, and all it shows where there is no WebGL
 * or where motion is turned down. North is up; the square is 44 km on a side.
 */
export function ContourMap() {
  return (
    <svg viewBox="0 0 1000 1000" aria-hidden="true">
      <defs>
        <radialGradient id="map-fade">
          <stop offset="0.86" stopColor="#fff" />
          <stop offset="0.985" stopColor="#000" />
        </radialGradient>
        <mask id="map-mask">
          <rect width="1000" height="1000" fill="url(#map-fade)" />
        </mask>
      </defs>
      <g mask="url(#map-mask)">
        <rect width="1000" height="1000" fill={PALETTE.zones.forest} />
        {contours.zones.map((shape) => {
          const zone = ZONES.find((candidate) => candidate.from === shape.elevation)!;
          return <path key={zone.id} d={shape.d} fill={PALETTE.zones[zone.id]} fillRule="evenodd" />;
        })}
        {contours.lines.map((line) => {
          const major = line.elevation % 1000 === 0;
          return (
            <path
              key={line.elevation}
              d={line.d}
              fill="none"
              stroke={PALETTE.ink}
              strokeOpacity={major ? 0.5 : 0.26}
              strokeWidth={major ? 1.3 : 0.8}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </g>
    </svg>
  );
}
