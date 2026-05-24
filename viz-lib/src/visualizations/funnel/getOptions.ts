import { isFinite, map, includes } from "lodash";
import { mergeOptions } from "@/visualizations/shared/mergeOptions";

const DEFAULT_OPTIONS = {
  stepCol: { colName: null, displayAs: "Steps" },
  valueCol: { colName: null, displayAs: "Value" },
  autoSort: true,
  sortKeyCol: { colName: null, reverse: false },
  itemsLimit: 100,
  percentValuesRange: { min: 0.01, max: 1000.0 },
  numberFormat: "0,0[.]00",
  percentFormat: "0[.]00%",
};

export { DEFAULT_OPTIONS };

export default function getOptions(options: any, { columns }: any) {
  return mergeOptions({
    defaults: DEFAULT_OPTIONS,
    options,
    context: { columns },
    postMerge: (result, ctx) => {
      const availableColumns = map(ctx?.columns, (c: any) => c.name);
      if (!includes(availableColumns, result.stepCol.colName)) {
        result.stepCol.colName = null;
      }
      if (!includes(availableColumns, result.valueCol.colName)) {
        result.valueCol.colName = null;
      }
      if (!includes(availableColumns, result.sortKeyCol.colName)) {
        result.sortKeyCol.colName = null;
      }

      if (!isFinite(result.itemsLimit)) {
        result.itemsLimit = DEFAULT_OPTIONS.itemsLimit;
      }
      if (result.itemsLimit < 2) {
        result.itemsLimit = 2;
      }

      if (result.autoSort) {
        result.sortKeyCol.colName = result.valueCol.colName;
        result.sortKeyCol.reverse = true;
      }

      return result;
    },
  });
}