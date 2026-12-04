/** Everything the guide states is taken from one of these. */
export interface Source {
  id: string;
  /** Short name used in the inline reference marks. */
  short: string;
  title: string;
  publisher: string;
  url: string;
  /** What the guide takes from it. */
  use: string;
}

export const SOURCES = [
  {
    id: "mck",
    short: "MCK",
    title: "Mount Kenya",
    publisher: "Mountain Club of Kenya",
    url: "https://www.mck.or.ke/rock-climbing-tips/mount-kenya/",
    use: "Summit heights, hut and camp altitudes, walking times and the description of each route.",
  },
  {
    id: "ewp",
    short: "EWP",
    title: "Mount Kenya walking routes, from the Mount Kenya Map and Guide",
    publisher: "Andrew Wielochowski, EWP",
    url: "https://maps.ewpnet.com/mkroute.htm",
    use: "The altitude of the Sirimon gate, the ground between the stops and the scramble up Point Lenana.",
  },
  {
    id: "wcmc",
    short: "WCMC",
    title: "World Heritage Datasheet: Mount Kenya National Park / Natural Forest",
    publisher: "IUCN and UN Environment World Conservation Monitoring Centre, updated October 2013",
    url: "http://world-heritage-datasheets.unep-wcmc.org/datasheet/output/site/mount-kenya-national-park-natural-forest/",
    use: "Geology, climate, the vegetation belts and their altitudes, the name, and the park's history.",
  },
  {
    id: "prinz",
    short: "Prinz 2018",
    title:
      "Mapping the Loss of Mt. Kenya's Glaciers: An Example of the Challenges of Satellite Monitoring of Very Small Glaciers",
    publisher: "R. Prinz, A. Heller, M. Ladner, L. Nicholson and G. Kaser. Geosciences 8(5), 174, 2018",
    url: "https://doi.org/10.3390/geosciences8050174",
    use: "Glacier loss between 2004 and 2016.",
  },
  {
    id: "hinzmann",
    short: "Hinzmann 2024",
    title:
      "Tropical glacier loss in East Africa: recent areal extents on Kilimanjaro, Mount Kenya, and in the Rwenzori Range from high-resolution remote sensing data",
    publisher:
      "A. Hinzmann, T. Mölg, M. Braun, N. J. Cullen, D. R. Hardy, G. Kaser and R. Prinz. Environmental Research: Climate 3(1), 011003, 2024",
    url: "https://doi.org/10.1088/2752-5295/ad1fd7",
    use: "Glacier area in 1899 and in 2021/22.",
  },
  {
    id: "aj1989",
    short: "AJ 1989",
    title: "In the Footsteps of Mackinder",
    publisher: "Nigel C. Gates. The Alpine Journal, 1989, pages 154 to 161",
    url: "https://www.alpinejournal.org.uk/Contents/Contents_1989-90_files/AJ%201989%20154-161%20Gates%20Mackinder.pdf",
    use: "The first ascent of Batian in 1899.",
  },
  {
    id: "aj1929",
    short: "AJ 1929",
    title: "Alpine Notes: Mount Kenya",
    publisher: "The Alpine Journal, volume 41, 1929, pages 218 to 230",
    url: "https://www.alpinejournal.org.uk/Contents/Contents_1929_files/AJ%201929%20Vol%2041%20218-230%20Alpine%20Notes.pdf",
    use: "The first ascent of Nelion in 1929.",
  },
  {
    id: "osm",
    short: "OSM",
    title: "OpenStreetMap",
    publisher: "OpenStreetMap contributors, Open Database Licence",
    url: "https://www.openstreetmap.org/copyright",
    use: "The line of each route and the positions of the peaks, huts, camps and tarns.",
  },
  {
    id: "tiles",
    short: "Terrain Tiles",
    title: "Terrain Tiles",
    publisher:
      "Mapzen, hosted by the Registry of Open Data on AWS. SRTM data courtesy of the U.S. Geological Survey",
    url: "https://registry.opendata.aws/terrain-tiles/",
    use: "The shape of the ground: every contour, the 3D relief and the elevation profiles.",
  },
] as const satisfies readonly Source[];

export type SourceId = (typeof SOURCES)[number]["id"];

export const sourceNumber = (id: SourceId) => SOURCES.findIndex((source) => source.id === id) + 1;
