import getOptions, { DEFAULT_OPTIONS } from "./getOptions";
import Renderer from "./Renderer";
import Editor from "./Editor";

export default {
  type: "FUNNEL",
  name: "Funnel",
  getOptions,
  defaults: DEFAULT_OPTIONS,
  Renderer,
  Editor,

  defaultRows: 10,
};
