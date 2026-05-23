import moment from "moment";
import { visualizationsSettings } from "@/visualizations/visualizationsSettings";

function formatNestedValue(value: any) {
  if (value !== null && typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch (e) {
      return String(value);
    }
  }
  return value;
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
  if (value === null || value === undefined) {
    return visualizationsSettings.nullValue || "";
  }

  if (moment.isMoment(value)) {
    if (columnType === "date") {
      return formatDate(value);
    }
    return formatDateTime(value);
  }

  if (typeof value === "boolean") {
    const booleanValues = visualizationsSettings.booleanValues || ["false", "true"];
    return value ? booleanValues[1] : booleanValues[0];
  }

  if (value !== null && typeof value === "object") {
    return formatNestedValue(value);
  }

  return value;
}
