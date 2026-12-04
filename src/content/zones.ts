import type { Zone } from "../lib/zones.ts";

/** What grows in each belt. Every line is from the World Heritage datasheet. */
export const ZONE_NOTES: Record<Zone["id"], { range: string; note: string }> = {
  forest: {
    range: "below 3,200 m",
    note: "Closed forest, and on the wet south and east a belt of bamboo that reaches 12 metres. Higher up, cloud woodland of East African rosewood hung with moss and lichen. The tree line sits at about 3,200 m.",
  },
  heath: {
    range: "3,200 to 3,500 m",
    note: "Cold and drier air take over. Tree heathers, African sage, proteas and everlasting flowers: aromatic, small-leaved shrubs in place of trees.",
  },
  moorland: {
    range: "3,500 to 3,800 m",
    note: "High rainfall and a thick layer of humus. Tussock grass grows waist-high, with sedges between the tussocks and little else.",
  },
  alpine: {
    range: "3,800 to 4,500 m",
    note: "The rosettes of giant lobelias and giant groundsels, plants built for a place where each day is summer and each night winter. Continuous plant cover ends at about 4,500 m.",
  },
  nival: {
    range: "above 4,500 m",
    note: "Mosses and lichens among the rocks, and the last of the ice. The snow line lies between 4,500 and 4,700 m.",
  },
};
