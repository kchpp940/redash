import { mergeOptions } from "@/visualizations/shared/mergeOptions";

import Renderer from "./Renderer";
import Editor from "./Editor";

export default {
  type: "SUNBURST_SEQUENCE",
  name: "Sunburst Sequence",
  defaults: {},
  getOptions: (options: any) =>
    mergeOptions({
      defaults: {},
      options,
    }),
  Renderer,
  Editor,

  defaultRows: 7,
};