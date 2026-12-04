# Kirinyaga

A field guide to Mount Kenya. Scroll, and the page walks one of three routes from the park gate to Point Lenana across a 3D model of the mountain, with the altitude, the vegetation belt and an elevation profile keeping pace.

![The Sirimon route approaching Shipton's Camp, with the altitude readout and elevation profile](docs/climb.jpg)

It is a concept site, not a guiding company. Every figure on the page carries a numbered reference to the source it came from.

## What is in it

- **The climb.** A pinned 3D view of the mountain. Scroll position maps to distance along the chosen route, so the view reaches each stop exactly as that stop's card reaches the middle of the screen. Sirimon, Naro Moru and Chogoria can be switched at the trailhead.
- **The mountain, the summits, the belts.** The name, four figures, the three highest points and who first climbed them, and the five vegetation belts drawn to scale.
- **The routes.** Three elevation profiles on one scale of distance and one of height, lined up on the summit.
- **The ice.** Glacier area in 1899 and in 2021/22, as two squares drawn to one scale.
- **Sources and method.** How the model was made, where it is wrong, and the nine sources.

## How it is built

**Data.** `scripts/build-data.ts` builds everything the page is drawn from, out of two open sources: elevation from [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) and the routes, peaks, huts and tarns from [OpenStreetMap](https://www.openstreetmap.org/copyright). It samples a 44 km square centred on Batian to a 1,024 by 1,024 grid, walks each route from stop to stop along the mapped paths, and traces the contours for the still map. The results are committed, so a normal build never touches the network.

**The elevation grid** is the largest thing the page loads, so it is packed with care. Each sample is stored as its difference from the plane through its west, north and north-west neighbours, folded onto the positive side, and written low bytes first. Gzipped, that is 460 KiB where the bare heights are 2 MiB. The browser unzips it with `DecompressionStream`.

**Altitudes.** A grid of 43 m cells rounds off sharp summits: it puts Point Lenana at 4,926 m where the survey says 4,985. The readout is therefore corrected to the published altitude at each stop and the correction carried in a straight line between stops. Climbing is summed along that corrected profile.

**The 3D view** is three.js with one custom shader. The vertex stage lifts a flat mesh from a height texture. The fragment stage samples the heights bicubically, tints by vegetation belt, shades from the north-west and draws contour lines every 50 m and 250 m, so the relief looks like the printed map it opens from. Place names are HTML, projected each frame, hidden when the ground is in the way and kept from overlapping.

**Scrolling** uses no library. The view is `position: sticky`; the story flows over it. Values that change every frame are written straight to the DOM, and React state holds only the chosen route.

**Without WebGL.** The first paint is a server-rendered SVG contour map, and the 3D scene is loaded after it. Where there is no WebGL 2, no graphics acceleration, or the visitor has asked for reduced motion, the still map stays and the route marker moves across it instead.

## Running it

Requires Node 22.18 or later.

```bash
npm install
npm run dev
```

| Script              | What it does                                          |
| ------------------- | ----------------------------------------------------- |
| `npm run dev`       | Development server                                    |
| `npm run build`     | Production build                                      |
| `npm test`          | Unit tests and data checks (Vitest)                   |
| `npm run lint`      | ESLint                                                |
| `npm run typecheck` | Route types, then `tsc`                               |
| `npm run format`    | Prettier                                              |
| `npm run data`      | Rebuild the data from Terrain Tiles and OpenStreetMap |

`npm run data` downloads its inputs once into `.cache/` and is offline after that.

## Layout

```
scripts/build-data.ts     the data pipeline
src/data/                 routes, places, contours (generated)
public/data/terrain.bin   the elevation grid (generated)
src/lib/                  geography, the grid, route maths, belts
src/scene/                the 3D view: surface, camera poses, terrain shader
src/components/           the stage, the profile, the sections
src/content/              the copy and its sources
tests/                    unit tests and checks on the generated data
```

## Stack

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, three.js, Vitest.

## Sources

1. Mountain Club of Kenya, [Mount Kenya](https://www.mck.or.ke/rock-climbing-tips/mount-kenya/)
2. Andrew Wielochowski, EWP, [Mount Kenya walking routes](https://maps.ewpnet.com/mkroute.htm)
3. IUCN and UNEP-WCMC, [World Heritage Datasheet: Mount Kenya National Park / Natural Forest](http://world-heritage-datasheets.unep-wcmc.org/datasheet/output/site/mount-kenya-national-park-natural-forest/)
4. Prinz et al., [Mapping the Loss of Mt. Kenya's Glaciers](https://doi.org/10.3390/geosciences8050174), Geosciences 8(5), 2018
5. Hinzmann et al., [Tropical glacier loss in East Africa](https://doi.org/10.1088/2752-5295/ad1fd7), Environmental Research: Climate 3(1), 2024
6. Nigel C. Gates, [In the Footsteps of Mackinder](https://www.alpinejournal.org.uk/Contents/Contents_1989-90_files/AJ%201989%20154-161%20Gates%20Mackinder.pdf), The Alpine Journal, 1989
7. [Alpine Notes: Mount Kenya](https://www.alpinejournal.org.uk/Contents/Contents_1929_files/AJ%201929%20Vol%2041%20218-230%20Alpine%20Notes.pdf), The Alpine Journal, 1929
8. [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors
9. [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), Mapzen, with SRTM data courtesy of the U.S. Geological Survey

## Licence

The code is under the [MIT Licence](LICENSE).

Map data is from OpenStreetMap contributors and is available under the [Open Database Licence](https://opendatacommons.org/licenses/odbl/). The files in `src/data/` are derived from it and carry the same licence.

This is a portrait of the mountain, not a map to walk by.
