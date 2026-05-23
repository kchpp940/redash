import { isNumber as lodashIsNumber, isString } from "lodash";
import moment from "moment";

export const ColumnType = {
  NULL: "null",
  NUMBER: "float",
  INTEGER: "integer",
  DATETIME: "datetime",
  DATE: "date",
  BOOLEAN: "boolean",
  OBJECT: "object",
  STRING: "string",
};

export function isNullValue(v) {
  return v === null || v === undefined;
}

export function isNumberValue(v) {
  if (isNullValue(v)) {
    return false;
  }
  if (lodashIsNumber(v)) {
    return true;
  }
  if (isString(v) && v.trim() !== "") {
    return !isNaN(Number(v));
  }
  return false;
}

export function isIntegerValue(v) {
  if (!isNumberValue(v)) {
    return false;
  }
  const num = Number(v);
  return Number.isInteger(num) && Math.abs(num) <= Number.MAX_SAFE_INTEGER;
}

export function isDateTimeValue(v) {
  if (!isString(v)) {
    return false;
  }
  if (v.length < 10) {
    return false;
  }
  if (!/^\d{4}-\d{2}-\d{2}/.test(v)) {
    return false;
  }
  const m = moment(v, moment.ISO_8601, true);
  if (m.isValid()) {
    return true;
  }
  const m2 = moment.utc(v, ["YYYY-MM-DDTHH:mm:ss", "YYYY-MM-DD HH:mm:ss", "YYYY-MM-DDTHH:mm:ss.SSS"], true);
  return m2.isValid();
}

export function isDateValue(v) {
  if (!isString(v)) {
    return false;
  }
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && moment.utc(v, "YYYY-MM-DD", true).isValid();
}

export function isBooleanValue(v) {
  if (typeof v === "boolean") {
    return true;
  }
  if (isString(v)) {
    const lower = v.toLowerCase().trim();
    return lower === "true" || lower === "false" || lower === "0" || lower === "1";
  }
  return false;
}

export function isObjectValue(v) {
  if (isNullValue(v)) {
    return false;
  }
  return typeof v === "object" && !Array.isArray(v);
}

export function inferValueType(v) {
  if (isNullValue(v)) {
    return ColumnType.NULL;
  }
  if (isDateTimeValue(v)) {
    return ColumnType.DATETIME;
  }
  if (isDateValue(v)) {
    return ColumnType.DATE;
  }
  if (isIntegerValue(v)) {
    return ColumnType.INTEGER;
  }
  if (isNumberValue(v)) {
    return ColumnType.NUMBER;
  }
  if (isBooleanValue(v)) {
    return ColumnType.BOOLEAN;
  }
  if (isObjectValue(v)) {
    return ColumnType.OBJECT;
  }
  return ColumnType.STRING;
}

export function inferColumnType(values) {
  if (!values || values.length === 0) {
    return ColumnType.STRING;
  }

  let hasNull = false;
  let nonNullTypes = new Set();

  for (const v of values) {
    const type = inferValueType(v);
    if (type === ColumnType.NULL) {
      hasNull = true;
    } else {
      nonNullTypes.add(type);
    }
  }

  if (nonNullTypes.size === 0) {
    return ColumnType.STRING;
  }

  if (nonNullTypes.size === 1) {
    const type = [...nonNullTypes][0];
    if (type === ColumnType.OBJECT) {
      return ColumnType.STRING;
    }
    return type;
  }

  if (nonNullTypes.has(ColumnType.STRING)) {
    return ColumnType.STRING;
  }

  if (nonNullTypes.has(ColumnType.DATETIME) && nonNullTypes.has(ColumnType.DATE)) {
    return ColumnType.DATETIME;
  }

  if (nonNullTypes.has(ColumnType.NUMBER) && nonNullTypes.has(ColumnType.INTEGER)) {
    return ColumnType.NUMBER;
  }

  if (
    nonNullTypes.size === 2 &&
    nonNullTypes.has(ColumnType.INTEGER) &&
    nonNullTypes.has(ColumnType.NUMBER)
  ) {
    return ColumnType.NUMBER;
  }

  return ColumnType.STRING;
}

export function convertValueByType(v, type) {
  if (isNullValue(v)) {
    return null;
  }

  switch (type) {
    case ColumnType.INTEGER:
      const intVal = parseInt(v, 10);
      return isNaN(intVal) ? null : intVal;
    case ColumnType.NUMBER:
      const floatVal = parseFloat(v);
      return isNaN(floatVal) ? null : floatVal;
    case ColumnType.DATETIME:
      const m = moment.utc(v, moment.ISO_8601, true);
      if (m.isValid()) {
        return m;
      }
      const m2 = moment.utc(v, ["YYYY-MM-DD HH:mm:ss", "YYYY-MM-DDTHH:mm:ss.SSS"], true);
      return m2.isValid() ? m2 : v;
    case ColumnType.DATE:
      const mDate = moment.utc(v, "YYYY-MM-DD", true);
      return mDate.isValid() ? mDate : v;
    case ColumnType.BOOLEAN:
      if (typeof v === "boolean") {
        return v;
      }
      const lower = String(v).toLowerCase().trim();
      return lower === "true" || lower === "1";
    case ColumnType.OBJECT:
      if (typeof v === "object") {
        return JSON.stringify(v);
      }
      return v;
    default:
      return v;
  }
}

export function normalizeValue(v, type, dateTimeFormat = "YYYY-MM-DD HH:mm:ss") {
  if (isNullValue(v)) {
    return null;
  }

  if (type === ColumnType.DATETIME || type === ColumnType.DATE) {
    if (moment.isMoment(v)) {
      return v.format(dateTimeFormat);
    }
    const m = moment.utc(v, moment.ISO_8601, true);
    if (m.isValid()) {
      return m.format(dateTimeFormat);
    }
  }

  if (moment.isMoment(v)) {
    return v.format(dateTimeFormat);
  }

  return v;
}
