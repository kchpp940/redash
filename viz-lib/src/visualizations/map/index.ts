import getOptions, { DEFAULT_OPTIONS } from "./getOptions";
import Renderer from "./Renderer";
import Editor from "./Editor";

export default {
  type: "MAP",
  name: "Map (Markers)",
  getOptions,
  defaults: DEFAULT_OPTIONS,
  Renderer,
  Editor,

  defaultColumns: 6,
  defaultRows: 8,
  minColumns: 2,
};
