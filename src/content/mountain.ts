import type { SourceId } from "./sources.ts";

export const NAME_NOTE = {
  body: "Kirinyaga is the mountain's Kikuyu name. The World Heritage datasheet writes it Kere Nyaga and translates it as Mountain of Brightness; Kenya is the same name as the Kamba say it, Kiinyaa. To the Kikuyu, Kamba and Meru who live around it this is a holy mountain, and Ngai, God, lives on its peaks.",
  refs: ["wcmc"] satisfies SourceId[],
};

export const FACTS: { figure: string; unit?: string; label: string; refs: SourceId[] }[] = [
  {
    figure: "5,199",
    unit: "m",
    label: "Batian, the highest of the peaks and the second-highest summit in Africa.",
    refs: ["wcmc", "mck"],
  },
  {
    figure: "2.6",
    unit: "million years",
    label: "Since the volcano's last eruptions. It once stood more than 6,500 m high.",
    refs: ["wcmc"],
  },
  {
    figure: "60",
    unit: "km",
    label: "The width of the massif around its base, an island above the plains.",
    refs: ["wcmc"],
  },
  {
    figure: "7",
    unit: "million",
    label: "People for whom the mountain's forests are a water catchment.",
    refs: ["wcmc"],
  },
];

export const PEAKS_NOTE = {
  body: "The summit is the plug of the old volcano. The crater eroded away long ago and the hard core is what stands, rising some 450 metres above the glaciers and scree on every side. Halford Mackinder, who made the first ascent, named the two highest points.",
  refs: ["mck", "aj1989"] satisfies SourceId[],
};

export const PEAKS: {
  name: string;
  metres: number;
  kind: string;
  note: string;
  refs: SourceId[];
}[] = [
  {
    name: "Batian",
    metres: 5199,
    kind: "Rock climb",
    note: "First climbed at noon on 13 September 1899 by Halford Mackinder with César Ollier and Joseph Brocherel, both of Courmayeur. They stayed about forty minutes and came down in mist.",
    refs: ["mck", "aj1989"],
  },
  {
    name: "Nelion",
    metres: 5188,
    kind: "Rock climb",
    note: "First climbed on 6 January 1929 by Eric Shipton and Percy Wyn-Harris, who went on across the Gate of the Mists to make the second ascent of Batian the same afternoon.",
    refs: ["mck", "aj1929"],
  },
  {
    name: "Point Lenana",
    metres: 4985,
    kind: "Walk",
    note: "The summit this guide walks to. Three routes end here, and any fit walker, suitably equipped, can reach it.",
    refs: ["mck"],
  },
];

/** Glacier area on Mount Kenya, in square kilometres (Hinzmann et al. 2024). */
export const ICE = {
  then: { year: "1899", km2: 1.64 },
  now: { year: "2021/22", km2: 0.069 },
  paragraphs: [
    {
      body: "The glaciers of Mount Kenya have been measured since 1899, the longest record of its kind in the tropics. Then they covered 1.64 square kilometres. By 2021/22 satellite images showed 0.069.",
      refs: ["hinzmann", "prinz"] satisfies SourceId[],
    },
    {
      body: "Between 2004 and 2016 alone the mountain lost 44% of its ice by area. The Lewis Glacier, the largest, lost 46% of its area and 57% of its volume, and split in two around an outcrop of rock. At that rate, the survey's authors wrote, the glaciers are gone before 2030.",
      refs: ["prinz"] satisfies SourceId[],
    },
  ],
};

export const CAUTION = {
  body: "This is a portrait of the mountain, not a map to walk by. Paths change, the weather turns fast and altitude is dangerous here: Mount Kenya accounts for a large share of the world's cases of high-altitude pulmonary oedema. Go with a guide, go slowly, and take current local advice.",
  refs: ["mck"] satisfies SourceId[],
};
