import type { CSSProperties, ReactNode } from "react";

import { CAUTION, FACTS, ICE, NAME_NOTE, PEAKS, PEAKS_NOTE } from "@/content/mountain";
import { ROUTE_NOTES } from "@/content/routes";
import { SOURCES } from "@/content/sources";
import { ZONE_NOTES } from "@/content/zones";
import { AREA_KM, ROUTES, TERRAIN } from "@/lib/data";
import { kilometres, metres } from "@/lib/format";
import { profilePath, profileY } from "@/lib/profile";
import type { Route } from "@/lib/route";
import { EXAGGERATION, PROFILE_CEILING, PROFILE_FLOOR, SITE } from "@/lib/view";
import { ZONES } from "@/lib/zones";

import { Refs } from "./refs";

const round10 = (value: number) => Math.round(value / 10) * 10;
const LONGEST_KM = Math.max(...ROUTES.map((route) => route.lengthKm));
const SUMMIT = ROUTES[0].stops[ROUTES[0].stops.length - 1];
const TOP = PEAKS[0].metres;

function Head({ index, label, children }: { index: string; label: string; children: ReactNode }) {
  return (
    <header className="reveal grid gap-x-8 gap-y-4 md:grid-cols-12">
      <p className="kicker md:col-span-3 md:pt-3">
        <span className="text-route-ink">{index}</span> / {label}
      </p>
      <h2 className="heading md:col-span-9">{children}</h2>
    </header>
  );
}

export function Mountain() {
  return (
    <section id="mountain" className="section" aria-labelledby="mountain-title">
      <Head index="01" label="The mountain">
        <span id="mountain-title">Mountain of Brightness</span>
      </Head>
      <div className="mt-10 grid gap-x-8 md:mt-14 md:grid-cols-12">
        <p className="lede reveal md:col-span-7 md:col-start-4">
          {NAME_NOTE.body}
          <Refs ids={NAME_NOTE.refs} />
        </p>
      </div>
      <dl className="mt-14 grid grid-cols-2 gap-x-8 gap-y-10 md:mt-24 md:grid-cols-4">
        {FACTS.map((fact) => (
          <div key={fact.label} className="reveal border-t border-ink pt-4">
            <dd className="figure text-[clamp(2.5rem,1.4rem+3.6vw,4.75rem)] leading-none">
              {fact.figure}
              {fact.unit && (
                <span className="ml-2 font-serif text-[0.24em] tracking-normal text-ink-soft italic">
                  {fact.unit}
                </span>
              )}
            </dd>
            <dt className="mt-4 max-w-[17rem] text-[0.9375rem] leading-normal">
              {fact.label}
              <Refs ids={fact.refs} />
            </dt>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function Summits() {
  return (
    <section id="summits" className="section" aria-labelledby="summits-title">
      <Head index="02" label="The summits">
        <span id="summits-title">Two climbs and a walk</span>
      </Head>
      <div className="mt-10 grid gap-x-8 md:mt-14 md:grid-cols-12">
        <p className="prose reveal md:col-span-7 md:col-start-4">
          {PEAKS_NOTE.body}
          <Refs ids={PEAKS_NOTE.refs} />
        </p>
      </div>
      <ol className="mt-12 border-t border-ink md:mt-20">
        {PEAKS.map((peak) => (
          <li
            key={peak.name}
            className="reveal grid gap-x-8 gap-y-3 border-b border-rule py-7 md:grid-cols-12 md:items-baseline md:py-9"
          >
            <h3 className="text-[clamp(2.25rem,1.5rem+2.6vw,4rem)] leading-none tracking-[-0.03em] md:col-span-5">
              {peak.name}
            </h3>
            <p className="flex items-baseline gap-4 md:col-span-3">
              <span className="figure text-[1.75rem] leading-none">
                {metres(peak.metres)}
                <span className="ml-1 text-[0.8125rem] tracking-normal text-ink-soft">m</span>
              </span>
              <span className="kicker">{peak.kind}</span>
            </p>
            <p className="max-w-[30rem] text-[0.9375rem] leading-normal md:col-span-4">
              {peak.note}
              <Refs ids={peak.refs} />
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Every stop on the three routes, once each, with the routes that pass it. */
const STOPS = ROUTES.flatMap((route) => route.stops.map((stop) => ({ stop, route }))).reduce<
  { name: string; ele: number; routes: string[] }[]
>((list, { stop, route }) => {
  const known = list.find((entry) => entry.name === stop.name);
  if (known) known.routes.push(route.name);
  else list.push({ name: stop.name, ele: stop.ele, routes: [route.name] });
  return list;
}, []);

export function Belts() {
  const span = TOP - PROFILE_FLOOR;
  const along = (altitude: number) => `${((altitude - PROFILE_FLOOR) / span) * 100}%`;
  return (
    <section id="belts" className="section" aria-labelledby="belts-title">
      <Head index="03" label="The belts">
        <span id="belts-title">Five belts, one above the other</span>
      </Head>

      <div
        className="ruler reveal mt-12 md:mt-20"
        role="img"
        aria-label={`The five vegetation belts to scale, from ${metres(PROFILE_FLOOR)} metres to the summit at ${metres(TOP)} metres`}
      >
        <div className="ruler-bands">
          {ZONES.map((zone) => (
            <span
              key={zone.id}
              style={{
                flexGrow: Math.min(zone.to, TOP) - Math.max(zone.from, PROFILE_FLOOR),
                background: `var(--zone-${zone.id})`,
              }}
            />
          ))}
        </div>
        {[PROFILE_FLOOR, ...ZONES.slice(1).map((zone) => zone.from), TOP].map((altitude, i, all) => (
          <span
            key={altitude}
            className="ruler-mark"
            data-edge={i === 0 ? "start" : i === all.length - 1 ? "end" : undefined}
            data-low={i === 2 ? "" : undefined}
            style={{ left: along(altitude) }}
          >
            {metres(altitude)}
          </span>
        ))}
      </div>
      <p className="kicker mt-9">
        Drawn to scale, in metres above the sea. Boundaries from the World Heritage datasheet
        <Refs ids={["wcmc"]} />
      </p>

      <ol className="mt-12 border-t border-ink md:mt-16">
        {[...ZONES].reverse().map((zone) => {
          const here = STOPS.filter((entry) => entry.ele >= zone.from && entry.ele < zone.to).sort(
            (a, b) => b.ele - a.ele,
          );
          return (
            <li
              key={zone.id}
              className="reveal grid gap-x-8 gap-y-3 border-b border-rule py-7 md:grid-cols-12 md:py-9"
            >
              <div className="flex items-baseline gap-4 md:col-span-4">
                <span
                  className="size-3.5 shrink-0 translate-y-0.5 rounded-full border border-rule"
                  style={{ background: `var(--zone-${zone.id})` }}
                  aria-hidden="true"
                />
                <div>
                  <h3 className="text-[1.75rem] leading-tight tracking-[-0.02em]">{zone.name}</h3>
                  <p className="kicker mt-1.5">{ZONE_NOTES[zone.id].range}</p>
                </div>
              </div>
              <p className="max-w-[32rem] text-[0.9375rem] leading-normal md:col-span-5">
                {ZONE_NOTES[zone.id].note}
                <Refs ids={["wcmc"]} />
              </p>
              <div className="md:col-span-3">
                <p className="kicker">Stops in this belt</p>
                {here.length === 0 ? (
                  <p className="mt-2 text-[0.9375rem] leading-snug text-ink-soft">
                    None. All three routes cross it between stops.
                  </p>
                ) : (
                  <ul className="mt-2 grid gap-1 text-[0.9375rem] leading-snug">
                    {here.map((entry) => (
                      <li key={entry.name} className="flex justify-between gap-4">
                        <span>{entry.name}</span>
                        <span className="figure text-[0.8125rem] text-ink-soft">{metres(entry.ele)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** A route's elevation profile, still, with its stops numbered. */
function RouteProfile({ route }: { route: Route }) {
  const line = profilePath(route);
  return (
    <div
      className="profile route-profile"
      style={{ "--share": route.lengthKm / LONGEST_KM } as CSSProperties}
      role="img"
      aria-label={`Elevation profile of the ${route.name} route: ${kilometres(route.lengthKm)} kilometres from ${metres(route.stops[0].ele)} to ${metres(SUMMIT.ele)} metres`}
    >
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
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
        <path d={`${line}L1000 100L0 100Z`} fill="var(--paper)" opacity="0.6" />
        <path d={line} fill="none" stroke="var(--ink)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </svg>
      {[3000, 4000, 5000].map((level) => (
        <span key={level} className="profile-level" style={{ top: `${profileY(level)}%` }}>
          {metres(level)}
        </span>
      ))}
      {route.stops.map((stop, i) => (
        <span
          key={stop.name}
          className="route-stop"
          style={{ left: `${(stop.km / route.lengthKm) * 100}%`, top: `${profileY(stop.ele)}%` }}
        >
          {i + 1}
        </span>
      ))}
    </div>
  );
}

export function Routes() {
  return (
    <section id="routes" className="section" aria-labelledby="routes-title">
      <Head index="04" label="The routes">
        <span id="routes-title">Three lines to one summit</span>
      </Head>
      <div className="mt-10 grid gap-x-8 md:mt-14 md:grid-cols-12">
        <p className="prose reveal md:col-span-7 md:col-start-4">
          The same three walks, side by side. Every profile is drawn to one scale of distance and one of
          height, and they are lined up on Point Lenana, so a longer line is a longer walk and a steeper line
          a steeper one.
        </p>
      </div>
      <div className="mt-12 border-t border-ink md:mt-20">
        {ROUTES.map((route) => {
          const notes = ROUTE_NOTES[route.id];
          return (
            <article
              key={route.id}
              className="reveal grid gap-x-8 gap-y-8 border-b border-rule py-9 md:grid-cols-12 md:py-12"
            >
              <div className="md:col-span-4">
                <p className="kicker">{notes.side}</p>
                <h3 className="mt-2 text-[clamp(2.25rem,1.5rem+2.2vw,3.5rem)] leading-none tracking-[-0.03em]">
                  {route.name}
                </h3>
                <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[0.9375rem] leading-snug">
                  <dt className="kicker pt-1">Distance</dt>
                  <dd className="figure">{kilometres(route.lengthKm)} km</dd>
                  <dt className="kicker pt-1">Climbing</dt>
                  <dd className="figure">{metres(round10(route.ascentM))} m</dd>
                  <dt className="kicker pt-1">Starts at</dt>
                  <dd>
                    {notes.start}, {metres(route.stops[0].ele)} m
                  </dd>
                  <dt className="kicker pt-1">Huts</dt>
                  <dd>
                    {notes.shelter}
                    <Refs ids={["mck"]} />
                  </dd>
                </dl>
              </div>
              <div className="md:col-span-8">
                <RouteProfile route={route} />
                <ol className="mt-7 grid gap-x-8 gap-y-1.5 text-[0.9375rem] leading-snug sm:grid-cols-2">
                  {route.stops.map((stop, i) => (
                    <li key={stop.name} className="flex items-baseline gap-3">
                      <span className="figure w-4 text-[0.75rem] text-route-ink">{i + 1}</span>
                      <span className="grow">{stop.name}</span>
                      <span className="figure text-[0.8125rem] text-ink-soft">
                        km {kilometres(stop.km)} / {metres(stop.ele)} m
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function Ice() {
  const left = ((ICE.now.km2 / ICE.then.km2) * 100).toFixed(1);
  const side = Math.sqrt(ICE.now.km2 / ICE.then.km2) * 100;
  return (
    <section id="ice" className="section ice" aria-labelledby="ice-title">
      <Head index="05" label="The ice">
        <span id="ice-title">The last of the ice</span>
      </Head>
      <div className="mt-12 grid gap-x-8 gap-y-14 md:mt-20 md:grid-cols-12">
        <figure className="reveal md:col-span-5">
          <div
            className="ice-squares"
            role="img"
            aria-label={`Two squares drawn to one scale: glacier area of ${ICE.then.km2} square kilometres in ${ICE.then.year} and ${ICE.now.km2} in ${ICE.now.year}`}
          >
            <p className="kicker absolute top-4 left-4">
              {ICE.then.year}
              <span className="figure mt-1 block text-[1.25rem] tracking-[-0.03em] text-paper normal-case">
                {ICE.then.km2} km²
              </span>
            </p>
            <span className="ice-now" style={{ width: `${side}%` } as CSSProperties} />
            <p className="kicker absolute bottom-4" style={{ left: `calc(${side}% + 1rem)` }}>
              {ICE.now.year}
              <span className="figure mt-1 block text-[1.25rem] tracking-[-0.03em] text-paper normal-case">
                {ICE.now.km2} km²
              </span>
            </p>
          </div>
          <figcaption className="kicker mt-4">
            Both squares to one scale. The larger is {Math.sqrt(ICE.then.km2).toFixed(2)} km on a side.
            <Refs ids={["hinzmann"]} />
          </figcaption>
        </figure>
        <div className="md:col-span-6 md:col-start-7">
          <p className="figure reveal text-[clamp(5rem,2rem+11vw,11rem)] leading-[0.82]">
            {left}
            <span className="ml-1 text-[0.4em]">%</span>
          </p>
          <p className="lede reveal mt-5 max-w-[26rem]">
            of the ice mapped in {ICE.then.year} was still there in {ICE.now.year}.
            <Refs ids={["hinzmann"]} />
          </p>
          <div className="mt-10 grid gap-5">
            {ICE.paragraphs.map((paragraph) => (
              <p key={paragraph.body} className="prose reveal text-[0.9375rem] leading-normal">
                {paragraph.body}
                <Refs ids={paragraph.refs} />
              </p>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function Sources() {
  return (
    <section id="sources" className="section" aria-labelledby="sources-title">
      <Head index="06" label="Sources and method">
        <span id="sources-title">Where every figure comes from</span>
      </Head>
      <div className="mt-12 grid gap-x-8 gap-y-16 md:mt-20 md:grid-cols-12">
        <div className="grid content-start gap-8 text-[0.9375rem] leading-normal md:col-span-5">
          <div>
            <h3 className="kicker text-ink!">The ground</h3>
            <p className="mt-2">
              The shape of the mountain comes from Terrain Tiles, which draw on SRTM elevation data. A square{" "}
              {AREA_KM.toFixed(0)} km on a side, centred on Batian, is sampled to a grid of{" "}
              {metres(TERRAIN.size)} by {metres(TERRAIN.size)} cells, about{" "}
              {((AREA_KM / TERRAIN.size) * 1000).toFixed(0)} m each. Every contour, the 3D relief and the
              profiles are drawn from that grid.
              <Refs ids={["tiles"]} />
            </p>
          </div>
          <div>
            <h3 className="kicker text-ink!">Altitudes</h3>
            <p className="mt-2">
              A grid that coarse rounds off sharp summits. It puts the top of the mountain at{" "}
              {metres(TERRAIN.max)} m where the survey says {metres(TOP)}, and Point Lenana at{" "}
              {metres(SUMMIT.grid)} m where the survey says {metres(SUMMIT.ele)}. So the altitude readout is
              corrected: at each stop with a published altitude it shows that figure, and between stops the
              correction is carried in a straight line. Where no published figure was found, the stop says so.
              <Refs ids={["mck", "ewp"]} />
            </p>
          </div>
          <div>
            <h3 className="kicker text-ink!">Routes</h3>
            <p className="mt-2">
              Each line follows a hiking route in OpenStreetMap (
              {ROUTES.map((route, i) => (
                <span key={route.id}>
                  {i > 0 && ", "}
                  <a href={`https://www.openstreetmap.org/relation/${route.relation}`} rel="noreferrer">
                    {route.name}
                  </a>
                </span>
              ))}
              ), joined to the mapped paths where a route stops short of the summit or the roadhead. It is the
              shortest way along those paths from one stop to the next. Distance is measured along the line.
              Climbing is the sum of every rise along the corrected profile, smoothed over 350 m so that noise
              in the grid is not counted, and rounded to ten metres.
              <Refs ids={["osm"]} />
            </p>
          </div>
          <div>
            <h3 className="kicker text-ink!">Drawing</h3>
            <p className="mt-2">
              The 3D relief is drawn {EXAGGERATION} times taller than life, so the shape of the ground reads
              at this size. Distances, altitudes and the profiles are as measured. North is up on the still
              map.
            </p>
          </div>
          <div className="border-l-2 border-route py-1 pl-5">
            <h3 className="kicker text-route-ink!">Before you go</h3>
            <p className="mt-2">
              {CAUTION.body}
              <Refs ids={CAUTION.refs} />
            </p>
          </div>
        </div>

        <ol className="border-t border-ink md:col-span-6 md:col-start-7">
          {SOURCES.map((source, i) => (
            <li
              key={source.id}
              id={`source-${source.id}`}
              className="source grid grid-cols-[2rem_1fr] gap-x-3 border-b border-rule py-5"
            >
              <span className="figure pt-0.5 text-[0.8125rem] text-route-ink">{i + 1}</span>
              <div>
                <a href={source.url} rel="noreferrer" className="text-[1.0625rem] leading-snug">
                  {source.title}
                </a>
                <p className="mt-1.5 text-[0.8125rem] leading-normal text-ink-soft">{source.publisher}</p>
                <p className="mt-1.5 text-[0.875rem] leading-normal">{source.use}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-rule px-(--gutter) pt-14 pb-10">
      <p className="display pb-[0.16em] text-[clamp(3.5rem,13vw,13rem)]" aria-hidden="true">
        Kirinyaga
      </p>
      <div className="mt-10 grid gap-x-8 gap-y-6 text-[0.875rem] leading-normal md:grid-cols-12">
        <p className="md:col-span-4">
          A concept site by{" "}
          <a href={SITE.authorUrl} rel="author">
            {SITE.author}
          </a>
          . It is not a guiding company and it sells nothing.
        </p>
        <p className="text-ink-soft md:col-span-5">
          Map data from OpenStreetMap contributors, under the Open Database Licence. Elevation from Terrain
          Tiles, with SRTM data courtesy of the U.S. Geological Survey.
        </p>
        <ul className="kicker flex gap-6 md:col-span-3 md:justify-end">
          <li>
            <a href={SITE.repo} className="text-ink!">
              Source code
            </a>
          </li>
          <li>
            <a href="#top" className="text-ink!">
              Back to top
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
