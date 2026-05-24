import { mergeOptions } from "@/visualizations/shared/mergeOptions";

import Renderer from "./Renderer";
import Editor from "./Editor";

const DEFAULT_OPTIONS = {
  controls: {
    enabled: false, // `false` means "show controls" o_O
  },
  rendererOptions: {
    table: {
      colTotals: true,
      rowTotals: true,
    },
  },
};

export { DEFAULT_OPTIONS };

export default {
  type: "PIVOT",
  name: "Pivot Table",
  defaults: DEFAULT_OPTIONS,
  getOptions: (options: any) =>
    mergeOptions({
      defaults: DEFAULT_OPTIONS,
      options,
    }),
  Renderer,
  Editor,

  defaultRows: 10,
  defaultColumns: 6,
  minColumns: 2,
};