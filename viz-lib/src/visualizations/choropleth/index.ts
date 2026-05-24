import getOptions, { DEFAULT_OPTIONS } from "./getOptions";
import Renderer from "./Renderer";
import Editor from "./Editor";

export default {
  type: "CHOROPLETH",
  name: "Map (Choropleth)",
  getOptions,
  defaults: DEFAULT_OPTIONS,
  Renderer,
  Editor,

  defaultColumns: 6,
  defaultRows: 8,
  minColumns: 2,
};
