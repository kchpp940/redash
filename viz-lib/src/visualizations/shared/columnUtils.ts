import _ from "lodash";
import { visualizationsSettings } from "@/visualizations/visualizationsSettings";
import { ColumnType } from "@/lib/columnType";

const filterTypes = ["filter", "multi-filter", "multiFilter"];

export function getColumnNameWithoutType(column: any) {
  let typeSplit;
  if (column.indexOf("::") !== -1) {
    typeSplit = "::";
  } else if (column.indexOf("__") !== -1) {
    typeSplit = "__";
  } else {
    return column;
  }

  const parts = column.split(typeSplit);
  if (parts[0] === "" && parts.length === 2) {
    return parts[1];
  }

  if (!_.includes(filterTypes, parts[1])) {
    return column;
  }

  return parts[0];
}

const NUMERIC_TYPES = [ColumnType.INTEGER, ColumnType.NUMBER, "integer", "float"];
const DATE_TYPES = [ColumnType.DATE, ColumnType.DATETIME, "date", "datetime"];
const BOOLEAN_TYPES = [ColumnType.BOOLEAN, "boolean"];

export function getColumnContentAlignment(type: any) {
  return NUMERIC_TYPES.indexOf(type) >= 0 || DATE_TYPES.indexOf(type) >= 0 || BOOLEAN_TYPES.indexOf(type) >= 0
    ? "right"
    : "left";
}

export function getDefaultColumnsOptions(columns: any, extraFields = {}) {
  const displayAs: { [key: string]: string } = {
    [ColumnType.INTEGER]: "number",
    [ColumnType.NUMBER]: "number",
    [ColumnType.BOOLEAN]: "boolean",
    [ColumnType.DATE]: "datetime",
    [ColumnType.DATETIME]: "datetime",
    integer: "number",
    float: "number",
    boolean: "boolean",
    date: "datetime",
    datetime: "datetime",
  };

  const defaultFields = {
    allowHTML: false,
    highlightLinks: false,
  };

  return _.map(columns, (col, index) => ({
    name: col.name,
    type: col.type,
    displayAs: displayAs[col.type] || "string",
    visible: true,
    order: 100000 + index,
    title: getColumnNameWithoutType(col.name),
    alignContent: getColumnContentAlignment(col.type),
    description: "",
    ...defaultFields,
    ...extraFields,
  }));
}

export function getDefaultFormatOptions(column: any) {
  const dateTimeFormat = {
    date: visualizationsSettings.dateFormat || "DD/MM/YYYY",
    datetime: visualizationsSettings.dateTimeFormat || "DD/MM/YYYY HH:mm",
    [ColumnType.DATE]: visualizationsSettings.dateFormat || "DD/MM/YYYY",
    [ColumnType.DATETIME]: visualizationsSettings.dateTimeFormat || "DD/MM/YYYY HH:mm",
  };
  const numberFormat = {
    integer: visualizationsSettings.integerFormat || "0,0",
    float: visualizationsSettings.floatFormat || "0,0.00",
    [ColumnType.INTEGER]: visualizationsSettings.integerFormat || "0,0",
    [ColumnType.NUMBER]: visualizationsSettings.floatFormat || "0,0.00",
  };
  return {
    dateTimeFormat: dateTimeFormat[column.type],
    numberFormat: numberFormat[column.type],
    nullValue: visualizationsSettings.nullValue,
    booleanValues: visualizationsSettings.booleanValues || ["false", "true"],
    imageUrlTemplate: "{{ @ }}",
    imageTitleTemplate: "{{ @ }}",
    imageWidth: "",
    imageHeight: "",
    linkUrlTemplate: "{{ @ }}",
    linkTextTemplate: "{{ @ }}",
    linkTitleTemplate: "{{ @ }}",
    linkOpenInNewTab: true,
  };
}

export function wereColumnsReordered(queryColumns: any, visualizationColumns: any) {
  queryColumns = _.map(queryColumns, col => col.name);
  visualizationColumns = _.map(visualizationColumns, col => col.name);

  visualizationColumns = _.filter(visualizationColumns, col => _.includes(queryColumns, col));
  queryColumns = _.filter(queryColumns, col => _.includes(visualizationColumns, col));

  for (let i = 0; i < queryColumns.length; i += 1) {
    if (visualizationColumns[i] !== queryColumns[i]) {
      return true;
    }
  }
  return false;
}

export function getColumnsOptions(columns: any, visualizationColumns: any, extraFields = {}) {
  const options = getDefaultColumnsOptions(columns, extraFields);

  if (wereColumnsReordered(columns, visualizationColumns)) {
    visualizationColumns = _.fromPairs(
      _.map(visualizationColumns, (col, index) => [col.name, _.extend({}, col, { order: index })])
    );
  } else {
    visualizationColumns = _.fromPairs(_.map(visualizationColumns, col => [col.name, _.omit(col, "order")]));
  }

  _.each(options, col => _.extend(col, visualizationColumns[col.name]));

  return _.sortBy(options, "order");
}
