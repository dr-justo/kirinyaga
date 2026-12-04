"use client";

import { type Ref, useId, useImperativeHandle, useRef } from "react";

import { metres } from "@/lib/format";
import { profilePath, profileY } from "@/lib/profile";
import type { Route } from "@/lib/route";
import { PROFILE_CEILING, PROFILE_FLOOR } from "@/lib/view";
import { ZONES } from "@/lib/zones";

export interface ProfileHandle {
  /** Moves the marker: `progress` is 0 at the start and 1 at the summit. */
  set(progress: number, altitude: number): void;
}

/** The live elevation profile in the readout: belts behind, the walked part in red. */
export function Profile({ route, ref }: { route: Route; ref: Ref<ProfileHandle> }) {
  const clipId = useId();
  const clip = useRef<SVGRectElement>(null);
  const dot = useRef<HTMLSpanElement>(null);
  const line = profilePath(route);

  useImperativeHandle(ref, () => ({
    set(progress, altitude) {
      clip.current?.setAttribute("width", (progress * 1000).toFixed(1));
      if (dot.current) {
        dot.current.style.left = `${(progress * 100).toFixed(2)}%`;
        dot.current.style.top = `${profileY(altitude).toFixed(2)}%`;
      }
    },
  }));

  return (
    <div className="profile">
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
        <defs>
          <clipPath id={clipId}>
            <rect ref={clip} x="0" y="-10" width="0" height="120" />
          </clipPath>
        </defs>
        {ZONES.map((zone) => {
          const top = Math.max(0, profileY(Math.min(zone.to, PROFILE_CEILING)));
          const bottom = Math.min(100, profileY(Math.max(zone.from, PROFILE_FLOOR)));
          return (
            <rect
              key={zone.id}
              x="0"
              y={top}
              width="1000"
              height={bottom - top}
              fill={`var(--zone-${zone.id})`}
              opacity="0.62"
            />
          );
        })}
        <path d={`${line}L1000 100L0 100Z`} fill="var(--paper)" opacity="0.55" />
        <path d={line} fill="none" stroke="var(--ink)" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
        <path
          d={line}
          fill="none"
          stroke="var(--route)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          clipPath={`url(#${clipId})`}
        />
      </svg>
      {ZONES.map((zone) => {
        const top = Math.max(0, profileY(Math.min(zone.to, PROFILE_CEILING)));
        const bottom = Math.min(100, profileY(Math.max(zone.from, PROFILE_FLOOR)));
        return (
          <span key={zone.id} className="profile-zone" style={{ top: `${(top + bottom) / 2}%` }}>
            {zone.name}
          </span>
        );
      })}
      {[3000, 4000, 5000].map((level) => (
        <span key={level} className="profile-level" style={{ top: `${profileY(level)}%` }}>
          {metres(level)}
        </span>
      ))}
      {route.stops.map((stop, i) => (
        <span
          key={stop.name}
          className="profile-tick"
          style={{ left: `${(stop.km / route.lengthKm) * 100}%` }}
        >
          {i + 1}
        </span>
      ))}
      <span ref={dot} className="profile-dot" style={{ left: 0, top: `${profileY(route.stops[0].ele)}%` }} />
    </div>
  );
}
