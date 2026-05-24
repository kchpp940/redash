import { visualizationsSettings } from "@/visualizations/visualizationsSettings";
import { mergeOptions } from "@/visualizations/shared/mergeOptions";

const DEFAULT_OPTIONS = {
  globalSeriesType: "column",
  sortX: true,
  legend: { enabled: true, placement: "auto", traceorder: "normal" },
  xAxis: { type: "-", labels: { enabled: true } },
  yAxis: [{ type: "linear" }, { type: "linear", opposite: true }],
  alignYAxesAtZero: false,
  error_y: { type: "data", visible: true },
  series: { stacking: null, error_y: { type: "data", visible: true } },
  seriesOptions: {},
  valuesOptions: {},
  columnMapping: {},
  direction: { type: "counterclockwise" },
  sizemode: "diameter",
  coefficient: 1,
  piesort: true,
  color_scheme: "Redash",
  lineShape: "linear",

  showDataLabels: false,
  numberFormat: "0,0[.]00000",
  percentFormat: "0[.]00%",
  dateTimeFormat: "",
  textFormat: "",

  enableLink: false,
  linkOpenNewTab: true,
  linkFormat: "",

  missingValuesAsZero: true,
};

export { DEFAULT_OPTIONS };

export default function getOptions(options: any) {
  return mergeOptions({
    defaults: DEFAULT_OPTIONS,
    options,
    dynamicDefaults: (rawOptions) => ({
      showDataLabels: rawOptions.globalSeriesType === "pie",
      dateTimeFormat: visualizationsSettings.dateTimeFormat,
    }),
    postMerge: (result) => {
      // Backward compatibility
      if (["normal", "percent"].indexOf(result.series.stacking) >= 0) {
        result.series.percentValues = result.series.stacking === "percent";
        result.series.stacking = "stack";
      }
      return result;
    },
  });
}