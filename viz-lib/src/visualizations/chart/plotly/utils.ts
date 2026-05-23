import { isUndefined } from "lodash";
import moment from "moment";
// @ts-expect-error ts-migrate(7016) FIXME: Could not find a declaration file for module 'plot... Remove this comment to see the full error message
import plotlyCleanNumber from "plotly.js/src/lib/clean_number";
import { ColumnType, ColumnTypeValue, normalizeValue as columnTypeNormalizeValue } from "@/lib/columnType";

export function cleanNumber(value: any) {
  return isUndefined(value) ? value : plotlyCleanNumber(value);
}

export function getSeriesAxis(series: any, options: any) {
  const seriesOptions = options.seriesOptions[series.name] || { type: options.globalSeriesType };
  if (seriesOptions.yAxis === 1 && (!options.series.stacking || seriesOptions.type === "line")) {
    return "y2";
  }
  return "y";
}

export function normalizeValue(value: any, axisType: any, dateTimeFormat = "YYYY-MM-DD HH:mm:ss") {
  if (value === null || value === undefined) {
    return null;
  }

  const mappedType: ColumnTypeValue | null =
    axisType === "datetime" ? ColumnType.DATETIME : axisType === "date" ? ColumnType.DATE : null;

  if (mappedType) {
    return columnTypeNormalizeValue(value, mappedType, dateTimeFormat);
  }

  if (moment.isMoment(value)) {
    return value.format(dateTimeFormat);
  }

  return value;
}
