import { mergeOptions } from "@/visualizations/shared/mergeOptions";

const DEFAULT_OPTIONS = {};

export { DEFAULT_OPTIONS };

export default function getOptions(options: any, { columns }: any) {
  return mergeOptions({
    defaults: DEFAULT_OPTIONS,
    options,
    context: { columns },
    columnsField: "columns",
    columnsConfig: {
      alignContent: "left",
    },
  });
}