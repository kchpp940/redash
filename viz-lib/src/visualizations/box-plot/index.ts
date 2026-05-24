import { mergeOptions } from "@/visualizations/shared/mergeOptions";

import Renderer from "./Renderer";
import Editor from "./Editor";

export default {
  type: "BOXPLOT",
  name: "Boxplot (Deprecated)",
  isDeprecated: true,
  defaults: {},
  getOptions: (options: any) =>
    mergeOptions({
      defaults: {},
      options,
    }),
  Renderer,
  Editor,

  defaultRows: 8,
  minRows: 5,
};