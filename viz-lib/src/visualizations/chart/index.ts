import getOptions from "./getOptions";
import Renderer from "./Renderer";
import Editor from "./Editor";
import { validateChartConfig, getMappedColumns, shouldValidateChart, isNumericType } from "./validation";

export { validateChartConfig, getMappedColumns, shouldValidateChart, isNumericType };
export type { ValidationIssue, ValidationResult } from "./validation";

export default {
  type: "CHART",
  name: "Chart",
  isDefault: true,
  getOptions,
  Renderer,
  Editor,

  defaultColumns: 6,
  defaultRows: 8,
  minColumns: 1,
  minRows: 5,
};
