import getOptions, { DEFAULT_OPTIONS } from "./getOptions";
import Renderer from "./Renderer";
import Editor from "./Editor";

export default {
  type: "COHORT",
  name: "Cohort",
  getOptions,
  defaults: DEFAULT_OPTIONS,
  Renderer,
  Editor,

  autoHeight: true,
  defaultRows: 8,
};
