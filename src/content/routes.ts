import type { SourceId } from "./sources.ts";

export interface Note {
  body: string;
  refs: SourceId[];
}

export interface RouteNotes {
  /** Which side of the mountain the route comes in from. */
  side: string;
  /** Where the drawn line begins. */
  start: string;
  /** Huts along the way, as the Mountain Club of Kenya lists them. */
  shelter: string;
  lede: Note;
  /** Keyed by stop name. */
  stops: Record<string, Note>;
}

/** The same summit ends every route. */
export const SUMMIT_NOTE: Note = {
  body: "The third-highest point on the mountain, and the highest that a fit walker, suitably equipped, can reach. Batian and Nelion stand a kilometre to the west, beyond the Lewis Glacier. Both are rock climbs.",
  refs: ["mck", "osm"],
};

export const ROUTE_NOTES: Record<string, RouteNotes> = {
  sirimon: {
    side: "From the north-west",
    start: "Sirimon Gate",
    shelter: "Old Moses, Shipton's Camp",
    lede: {
      body: "Up through forest to a roadhead on the moorland, then across a run of ridges into the long Mackinder Valley. The Mountain Club of Kenya calls it the easiest way to the north side of the peaks.",
      refs: ["mck", "ewp"],
    },
    stops: {
      "Sirimon Gate": {
        body: "The park gate, ten kilometres up a signposted track off the Nanyuki to Timau road. A paved road climbs on through the forest. This is buffalo and elephant country, and the advice is to be out of it before dark.",
        refs: ["mck", "ewp"],
      },
      "Old Moses Camp": {
        body: "The roadhead, at the edge of the moorland. Behind the hut the track climbs 300 metres to a communications station and splits: left for the direct line to the Mackinder Valley, right for the longer way round by Liki North.",
        refs: ["mck", "ewp"],
      },
      "Shipton's Camp": {
        body: "Six to seven hours from Old Moses by the direct line. The path crosses the Liki North River, climbs into the Mackinder Valley and follows it to the cliffs beneath Shipton's Cave, then pulls steeply up to the hut.",
        refs: ["mck"],
      },
      "Harris Tarn": {
        body: "From Shipton's the left-hand path climbs to this tarn under the north side of Lenana. The top is about an hour above: an exposed scramble by the north ridge, or a slightly easier line across the north face. In ice, both ask for an axe and crampons.",
        refs: ["mck", "ewp"],
      },
    },
  },
  "naro-moru": {
    side: "From the west",
    start: "Met Station roadhead",
    shelter: "Met Station, Mackinder's Camp, Austrian Hut",
    lede: {
      body: "The shortest and most popular way to the peaks, up the Teleki Valley. Its speed is the catch. The Mountain Club of Kenya advises walking the first day from the park gate, not driving it, to give the body time with the altitude.",
      refs: ["mck", "ewp"],
    },
    stops: {
      "Met Station": {
        body: "The roadhead, at the end of the paved road from the park gate at 2,400 m. A concrete track climbs past the station and narrows to a footpath at the edge of the forest. Then comes a steep, marshy stretch known as the vertical bog.",
        refs: ["mck"],
      },
      "Mackinder's Camp": {
        body: "Five to six hours from the Met Station. The path gains the crest of a ridge at 4,000 m with the Teleki Valley below, contours the valley's south side and drops to its floor. The camp looks straight at the south side of the peaks.",
        refs: ["mck"],
      },
      "Austrian Hut": {
        body: "Three or four hours more. The path takes the left side of the valley, then makes a long pull up the lateral moraine of the Lewis Glacier to a rocky bluff. The club advises against coming here from the Met Station in a single day.",
        refs: ["mck"],
      },
    },
  },
  chogoria: {
    side: "From the east",
    start: "Chogoria Gate",
    shelter: "None: a camping route",
    lede: {
      body: "Along the north side of the Gorges Valley to the tarns under the peaks. The Mountain Club of Kenya considers it the most picturesque route on the mountain. It has no huts, so walkers carry their own camp.",
      refs: ["mck"],
    },
    stops: {
      "Chogoria Gate": {
        body: "The park gate, 29 kilometres of four-wheel-drive track above Chogoria town, with the Meru Mt Kenya Bandas beside it. Below here the track has come up through rain forest, then bamboo, then parkland.",
        refs: ["mck", "ewp"],
      },
      "Hall Tarns": {
        body: "Six to nine hours from the gate. The path keeps to the north side of the Gorges Valley and comes out on a plateau of small tarns, with Lake Michaelson below.",
        refs: ["mck"],
      },
      "Simba Col": {
        body: "Above Hall Tarns the path splits. The right-hand branch climbs to this col, where one path drops to Shipton's Camp and another carries on up the ridge to Harris Tarn and the summit.",
        refs: ["mck"],
      },
    },
  },
};
