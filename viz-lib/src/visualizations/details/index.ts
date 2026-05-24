import getOptions, { DEFAULT_OPTIONS } from "./getOptions";
import Renderer from "./Renderer";
import Editor from "./Editor";

export default {
  type: "DETAILS",
  name: "Details View",
  getOptions,
  defaults: DEFAULT_OPTIONS,
  Renderer,
  Editor,
  defaultColumns: 4,
  defaultRows: 2,
};
