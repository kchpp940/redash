import moment from "moment";
import { getFormatConfig } from "@/lib/formatConfig";

function formatDateTime(value: any) {
  if (!value) {
    return "";
  }

  const parsed = moment(value);
  if (!parsed.isValid()) {
    return "-";
  }

  const config = getFormatConfig();
  return parsed.format(config.dateTimeFormat);
}

function formatDate(value: any) {
  if (!value) {
    return "";
  }

  const parsed = moment(value);
  if (!parsed.isValid()) {
    return "-";
  }

  const config = getFormatConfig();
  return parsed.format(config.dateFormat);
}

export function formatColumnValue(value: any, columnType = null) {
  if (moment.isMoment(value)) {
    if (columnType === "date") {
      return formatDate(value);
    }
    return formatDateTime(value);
  }

  if (typeof value === "boolean") {
    const config = getFormatConfig();
    return config.booleanValues[value ? 1 : 0];
  }

  return value;
}