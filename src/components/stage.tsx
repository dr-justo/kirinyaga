"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";

import { ROUTE_NOTES, SUMMIT_NOTE } from "@/content/routes";
import { AREA_KM, place, ROUTES, TERRAIN } from "@/lib/data";
import { degreesMinutes, kilometres, metres } from "@/lib/format";
import { toUnit } from "@/lib/geo";
import { altitudeAt, kmAtScroll, pointAt, type Route } from "@/lib/route";
import { zoneAt } from "@/lib/zones";
import type { SceneHandle, SceneView } from "@/scene";

import { Profile, type ProfileHandle } from "./profile";
import { Refs } from "./refs";

const NAV = [
  ["The climb", "#climb"],
  ["Summits", "#summits"],
  ["Belts", "#belts"],
  ["Routes", "#routes"],
  ["Ice", "#ice"],
  ["Sources", "#sources"],
] as const;

const BATIAN = place("Batian");

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const round10 = (value: number) => Math.round(value / 10) * 10;
const two = (value: number) => String(value).padStart(2, "0");

/** Each route as an SVG polyline over the still map. */
const TRACES = ROUTES.map((route) =>
  route.points
    .map(([lon, lat]) => {
      const [u, v] = toUnit(TERRAIN, [lon, lat]);
      return `${(u * 1000).toFixed(1)},${(v * 1000).toFixed(1)}`;
    })
    .join(" "),
);

const percent = (route: Route, km: number) => {
  const [u, v] = toUnit(TERRAIN, pointAt(route, km));
  return { left: `${(u * 100).toFixed(2)}%`, top: `${(v * 100).toFixed(2)}%` };
};

/**
 * The opening and the climb. A view of the mountain is pinned to the screen
 * while the title, the choice of route and a card for every stop scroll over
 * it; how far the page has scrolled sets how far up the route the view has
 * walked. The view is the still contour map until the 3D scene has loaded, and
 * stays the still map where there is no WebGL or motion is turned down.
 */
export function Stage({ poster }: { poster: ReactNode }) {
  const [routeId, setRouteId] = useState(ROUTES[0].id);
  const route = ROUTES.find((candidate) => candidate.id === routeId)!;
  const notes = ROUTE_NOTES[route.id];

  const root = useRef<HTMLElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const posterBox = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const hud = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLDivElement>(null);
  const chart = useRef<HTMLDivElement>(null);
  const altitude = useRef<HTMLSpanElement>(null);
  const zone = useRef<HTMLParagraphElement>(null);
  const distance = useRef<HTMLSpanElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const profile = useRef<ProfileHandle>(null);
  const stops = useRef<(HTMLLIElement | null)[]>([]);

  const scene = useRef<SceneHandle | null>(null);
  const current = useRef<{ route: Route; view: SceneView }>({
    route,
    view: { intro: 0, km: 0, outro: 0 },
  });

  // Scroll position -> distance walked -> readout, marker and camera.
  useEffect(() => {
    const stage = root.current!;
    let frame = 0;
    let top = 0;
    let end = 0;
    let height = 0;
    let anchors: number[] = [];

    const apply = () => {
      const y = window.scrollY;
      const first = anchors[0];
      const last = anchors[anchors.length - 1];
      const from = top + height * 0.12;
      const km = kmAtScroll(route, anchors, y);
      const next: SceneView = {
        intro: clamp01((y - from) / Math.max(1, first - from)),
        km,
        outro: clamp01((y - last) / Math.max(1, end - last)),
      };
      current.current = { route, view: next };

      const phase = y < top + height * 0.55 ? "hero" : y >= last - 2 ? "summit" : "climb";
      if (stage.dataset.phase !== phase) stage.dataset.phase = phase;

      const here = altitudeAt(route, km);
      const write = (node: HTMLElement | null, text: string) => {
        if (node && node.textContent !== text) node.textContent = text;
      };
      write(altitude.current, metres(here));
      write(zone.current, zoneAt(here).name);
      write(distance.current, kilometres(km));
      profile.current?.set(km / route.lengthKm, here);
      if (marker.current) Object.assign(marker.current.style, percent(route, km));
      // The readout is fixed, so it has to leave with the stage when the stage scrolls away.
      if (hud.current) hud.current.style.transform = y > end ? `translate3d(0,${end - y}px,0)` : "";
      scene.current?.setView(next);
    };

    const measure = () => {
      if (!view.current) return;
      height = view.current.clientHeight;
      top = stage.getBoundingClientRect().top + window.scrollY;
      end = top + stage.offsetHeight - height;
      // The scroll position at which each stop's card sits mid-screen.
      anchors = route.stops.map((_, i) => {
        const card = stops.current[i]!.firstElementChild!.getBoundingClientRect();
        return card.top + window.scrollY + card.height / 2 - height / 2;
      });
      apply();
    };

    const onScroll = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        apply();
      });
    };

    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    window.addEventListener("scroll", onScroll, { passive: true });
    measure();
    scene.current?.setRoute(route);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [route]);

  // The 3D scene: fetched after first paint, and only where it will be welcome.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const stage = root.current!;
    let cancelled = false;
    let handle: SceneHandle | null = null;

    const start = async () => {
      try {
        const [{ createScene }, response] = await Promise.all([
          import("@/scene"),
          fetch("/data/terrain.bin"),
        ]);
        if (!response.ok || !response.body) return;
        const unzipped = response.body.pipeThrough(new DecompressionStream("gzip"));
        const packed = new Uint8Array(await new Response(unzipped).arrayBuffer());
        if (cancelled) return;
        handle = createScene({
          canvas: canvas.current!,
          labels: labels.current!,
          avoid: [readout.current!, chart.current!],
          packed,
          route: current.current.route,
          view: current.current.view,
        });
        if (!handle) return;
        scene.current = handle;
        // Open on the same plan view as the still map, so one dissolves into the other.
        handle.begin(posterBox.current!.getBoundingClientRect());
        stage.dataset.scene = "on";
      } catch {
        // The still map stays.
      }
    };

    const timer = window.setTimeout(start, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      handle?.dispose();
      scene.current = null;
      delete stage.dataset.scene;
    };
  }, []);

  return (
    <section
      ref={root}
      className="stage"
      data-phase="hero"
      aria-label="Mount Kenya, from the gate to the summit"
    >
      <div ref={view} className="stage-view">
        <div
          ref={posterBox}
          className="poster"
          role="img"
          aria-label="Contour map of Mount Kenya with the three walking routes to Point Lenana"
        >
          {poster}
          <svg viewBox="0 0 1000 1000" aria-hidden="true">
            {ROUTES.map((candidate, i) => {
              const chosen = candidate.id === route.id;
              return (
                <polyline
                  key={candidate.id}
                  points={TRACES[i]}
                  fill="none"
                  stroke={chosen ? "var(--route)" : "var(--ink)"}
                  strokeOpacity={chosen ? 1 : 0.55}
                  strokeWidth={chosen ? 2.25 : 1}
                  strokeDasharray={chosen ? undefined : "2 4"}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>
          <span className="map-label map-label--peak is-on" style={poster2d(BATIAN.lon, BATIAN.lat)}>
            <span>
              Batian <b>{metres(BATIAN.ele)}</b>
            </span>
          </span>
          {ROUTES.map((candidate) => (
            <span
              key={candidate.id}
              className={`map-label is-on ${candidate.id === route.id ? "map-label--stop" : "map-label--minor"}`}
              style={poster2d(candidate.points[0][0], candidate.points[0][1])}
            >
              <span>{candidate.stops[0].name}</span>
            </span>
          ))}
          <span ref={marker} className="walker is-on" style={percent(route, 0)} />
        </div>
        <canvas ref={canvas} className="scene-canvas" aria-hidden="true" />
        <div ref={labels} className="scene-labels" aria-hidden="true" />
      </div>

      <div ref={hud} className="hud" aria-hidden="true">
        <div ref={readout} className="hud-read">
          <div>
            <p className="kicker">{route.name} route</p>
            <p className="hud-alt">
              <span ref={altitude}>{metres(route.stops[0].ele)}</span>
              <small>m</small>
            </p>
          </div>
          <div>
            <p ref={zone} className="hud-zone">
              {zoneAt(route.stops[0].ele).name}
            </p>
            <p className="kicker mt-1">
              km <span ref={distance}>0.0</span> of {kilometres(route.lengthKm)}
            </p>
          </div>
        </div>
        <div ref={chart} className="hud-profile">
          <Profile route={route} ref={profile} />
        </div>
      </div>

      <div className="stage-flow">
        <header className="hero flex h-svh min-h-[36rem] flex-col justify-between px-(--gutter) pt-5 pb-7 md:pt-7 md:pb-10">
          <nav aria-label="Sections" className="enter flex items-baseline justify-between gap-6">
            <a href="#top" className="kicker text-ink! no-underline">
              Kirinyaga <span className="text-ink-soft">/ Field guide</span>
            </a>
            <ul className="hidden gap-7 md:flex">
              {NAV.map(([label, href]) => (
                <li key={href}>
                  <a href={href} className="kicker no-underline transition-colors hover:text-ink">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div id="top">
            <p className="kicker enter" style={{ "--i": 1 } as CSSProperties}>
              A field guide to Mount Kenya
            </p>
            <h1
              className="display enter mt-3 -ml-[0.04em] text-[clamp(4.25rem,17vw,17rem)]"
              style={{ "--i": 2 } as CSSProperties}
            >
              Kirinyaga
            </h1>
            <div className="mt-6 flex flex-col gap-8 md:mt-8 md:flex-row md:items-end md:justify-between">
              <p className="lede enter max-w-[31rem]" style={{ "--i": 3 } as CSSProperties}>
                An extinct volcano on the equator, {metres(BATIAN.ele)} metres high, still holding the last of
                its ice. Scroll to walk it, from the park gate to Point Lenana.
              </p>
              <div
                className="enter flex items-end justify-between gap-10"
                style={{ "--i": 4 } as CSSProperties}
              >
                <dl className="kicker grid grid-cols-[auto_auto] gap-x-5 gap-y-1">
                  <dt>Summit</dt>
                  <dd className="text-ink">
                    {degreesMinutes(BATIAN.lat, "N", "S")} {degreesMinutes(BATIAN.lon, "E", "W")}
                  </dd>
                  <dt>Sheet</dt>
                  <dd className="text-ink">
                    {AREA_KM.toFixed(0)} x {AREA_KM.toFixed(0)} km, north up
                  </dd>
                  <dt>Contours</dt>
                  <dd className="text-ink">Every 250 m</dd>
                </dl>
                <a
                  href="#climb"
                  className="scroll-cue kicker relative pb-12 text-ink! no-underline after:absolute after:bottom-0 after:left-1/2 after:h-9 after:w-px after:bg-ink"
                >
                  Scroll
                </a>
              </div>
            </div>
          </div>
        </header>

        <div id="climb" className="flex min-h-svh scroll-mt-0 items-center px-(--gutter) py-24">
          <div className="card">
            <p className="kicker">The climb</p>
            <h2 className="mt-2 text-[2.25rem] leading-none tracking-[-0.03em]">Three ways up</h2>
            <p className="mt-4">
              Three walking routes meet on Point Lenana. Choose one, then scroll to walk it.
            </p>
            <fieldset className="mt-5 grid gap-2">
              <legend className="sr-only">Route</legend>
              {ROUTES.map((candidate) => (
                <label key={candidate.id} className="route-choice">
                  <input
                    type="radio"
                    name="route"
                    value={candidate.id}
                    checked={candidate.id === route.id}
                    onChange={() => setRouteId(candidate.id)}
                    className="sr-only"
                  />
                  <span className="text-[1.3125rem] leading-tight">{candidate.name}</span>
                  <span className="figure self-center text-[0.9375rem]">
                    {kilometres(candidate.lengthKm)} km
                  </span>
                  <span className="kicker">{ROUTE_NOTES[candidate.id].side}</span>
                  <span className="kicker text-right">+{metres(round10(candidate.ascentM))} m</span>
                </label>
              ))}
            </fieldset>
            <p className="mt-5 text-[0.9375rem] leading-normal" aria-live="polite">
              {notes.lede.body}
              <Refs ids={notes.lede.refs} />
            </p>
          </div>
        </div>

        <ol>
          {route.stops.map((stop, i) => {
            const next = route.stops[i + 1];
            const note = notes.stops[stop.name] ?? SUMMIT_NOTE;
            return (
              <li
                key={`${route.id}:${stop.name}`}
                ref={(node) => {
                  stops.current[i] = node;
                }}
                className="stop"
                style={{ "--leg": next ? next.km - stop.km : 0 } as CSSProperties}
              >
                <article className="card">
                  <p className="kicker flex justify-between gap-4">
                    <span>
                      Stop {two(i + 1)} of {two(route.stops.length)}
                    </span>
                    <span>km {kilometres(stop.km)}</span>
                  </p>
                  <h3 className="mt-3 text-[2rem] leading-[1.05] tracking-[-0.025em]">{stop.name}</h3>
                  <p className="mt-3 flex items-baseline gap-3">
                    <span className="figure text-[1.75rem] leading-none">
                      {metres(stop.ele)}
                      <span className="ml-1 text-[0.8125rem] tracking-normal text-ink-soft">m</span>
                      {stop.source !== "grid" && <Refs ids={[stop.source]} />}
                    </span>
                    <span className="text-ink-soft italic">{zoneAt(stop.ele).name}</span>
                  </p>
                  {stop.source === "grid" && (
                    <p className="kicker mt-1.5 normal-case tracking-[0.04em]">
                      Read off the elevation grid; no survey figure found.
                    </p>
                  )}
                  <p className="mt-4 text-[0.9375rem] leading-normal">
                    {note.body}
                    <Refs ids={note.refs} />
                  </p>
                  {next && (
                    <p className="kicker mt-5 border-t border-rule pt-3">
                      Next: {next.name}, {kilometres(next.km - stop.km)} km on, {metres(next.ele - stop.ele)}{" "}
                      m higher
                    </p>
                  )}
                </article>
              </li>
            );
          })}
        </ol>
        <div className="h-[80svh]" />
      </div>
    </section>
  );
}

function poster2d(lon: number, lat: number): CSSProperties {
  const [u, v] = toUnit(TERRAIN, [lon, lat]);
  return {
    left: `${(u * 100).toFixed(2)}%`,
    top: `${(v * 100).toFixed(2)}%`,
    transform: "translate(-50%, -100%)",
  };
}
