import moment from "moment";
import { isPlainObject, isArray } from "lodash";
import { visualizationsSettings } from "@/visualizations/visualizationsSettings";

export function mergeWithoutArrayMerge(...sources: any[]): any {
  const result: any = {};
  for (const source of sources) {
    if (!source) continue;
    for (const key of Object.keys(source)) {
      const value = source[key];
      if (isArray(value)) {
        result[key] = value;
      } else if (isPlainObject(value)) {
        result[key] = mergeWithoutArrayMerge(result[key] || {}, value);
      } else {
        result[key] = value;
      }
    }
  }
  return result;
}

function formatDateTime(value: any) {
  if (!value) {
    return "";
  }

  const parsed = moment(value);
  if (!parsed.isValid()) {
    return "-";
  }

  return parsed.format(visualizationsSettings.dateTimeFormat);
}

function formatDate(value: any) {
  if (!value) {
    return "";
  }

  const parsed = moment(value);
  if (!parsed.isValid()) {
    return "-";
  }

  return parsed.format(visualizationsSettings.dateFormat);
}

export function formatColumnValue(value: any, columnType = null) {
  if (moment.isMoment(value)) {
    if (columnType === "date") {
      return formatDate(value);
    }
    return formatDateTime(value);
  }

  if (typeof value === "boolean") {
    return value.toString();
  }

  return value;
}
