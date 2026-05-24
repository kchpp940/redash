import { mergeOptions } from "@/visualizations/shared/mergeOptions";

import Renderer from "./Renderer";
import Editor from "./Editor";

const DEFAULT_OPTIONS = {
  column: "",
  frequenciesColumn: "",
  wordLengthLimit: { min: null, max: null },
  wordCountLimit: { min: null, max: null },
};

export { DEFAULT_OPTIONS };

export default {
  type: "WORD_CLOUD",
  name: "Word Cloud",
  defaults: DEFAULT_OPTIONS,
  getOptions: (options: any) =>
    mergeOptions({
      defaults: DEFAULT_OPTIONS,
      options,
    }),
  Renderer,
  Editor,

  defaultRows: 8,
};