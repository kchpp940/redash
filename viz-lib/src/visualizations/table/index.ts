import getOptions, { DEFAULT_OPTIONS } from "./getOptions";
import Renderer from "./Renderer";
import Editor from "./Editor";

export default {
  type: "TABLE",
  name: "Table",
  getOptions,
  defaults: DEFAULT_OPTIONS,
  Renderer,
  Editor,

  autoHeight: true,
  defaultRows: 14,
  defaultColumns: 6,
  minColumns: 2,
};
