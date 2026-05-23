import { isArray, isEmpty, each } from "lodash";

export type ValidationIssueField =
  | "x"
  | "y"
  | "series"
  | "yError"
  | "color"
  | "sort"
  | "stacking"
  | "missingValues"
  | "legend"
  | "yAxis"
  | "grouping"
  | "general";

export interface ValidationIssue {
  level: "error" | "warning" | "info";
  field: ValidationIssueField;
  columnName?: string;
  reason: string;
}

export interface ValidationResult {
  hasBlockingErrors: boolean;
  issues: ValidationIssue[];
}

interface ColumnDef {
  name: string;
  type?: string;
}

export function getMappedColumns(options: any) {
  const result: Record<string, any> = { x: null, y: [], series: null, yError: null, size: null, zVal: null };
  each(options.columnMapping, (type, column) => {
    if (type === "y") {
      result.y.push(column);
    } else if (type === "x" && !result.x) {
      result.x = column;
    } else if (type === "series" && !result.series) {
      result.series = column;
    } else if (type === "yError" && !result.yError) {
      result.yError = column;
    }
  });
  return result;
}

export function isNumericType(type?: string) {
  if (!type) return true;
  const t = String(type).toLowerCase();
  return (
    t.indexOf("int") >= 0 ||
    t.indexOf("float") >= 0 ||
    t.indexOf("double") >= 0 ||
    t.indexOf("real") >= 0 ||
    t.indexOf("decimal") >= 0 ||
    t.indexOf("number") >= 0 ||
    t.indexOf("numeric") >= 0 ||
    t === "-"
  );
}

function isColorValid(hex: string | null | undefined) {
  if (!hex) return true;
  if (typeof hex !== "string") return false;
  return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(hex);
}

export function validateChartConfig(options: any, data: any): ValidationResult {
  const issues: ValidationIssue[] = [];
  const mapped = getMappedColumns(options);

  const columns: ColumnDef[] =
    data && isArray(data.columns) ? (data.columns as ColumnDef[]) : [];
  const columnByName = new Map(columns.map(c => [c.name, c]));

  const addIssue = (issue: ValidationIssue) => issues.push(issue);

  if (!mapped.x) {
    addIssue({
      level: "error",
      field: "x",
      reason: "No X column selected. The chart may render as blank or use an implicit index.",
    });
  } else {
    const col = columnByName.get(mapped.x);
    if (!col) {
      addIssue({
        level: "error",
        field: "x",
        columnName: mapped.x,
        reason: `X column "${mapped.x}" does not exist in the query result.`,
      });
    } else if (
      col.type &&
      (options.xAxis && options.xAxis.type === "logarithmic") &&
      !isNumericType(col.type)
    ) {
      addIssue({
        level: "error",
        field: "x",
        columnName: mapped.x,
        reason: `X axis is logarithmic but column "${mapped.x}" has non-numeric type "${col.type}".`,
      });
    }
  }

  if (isEmpty(mapped.y)) {
    addIssue({
      level: "error",
      field: "y",
      reason: "No Y column(s) selected. The chart will have no data series to display.",
    });
  } else {
    each(mapped.y, (colName: string) => {
      const col = columnByName.get(colName);
      if (!col) {
        addIssue({
          level: "error",
          field: "y",
          columnName: colName,
          reason: `Y column "${colName}" does not exist in the query result.`,
        });
      } else if (col.type && !isNumericType(col.type)) {
        addIssue({
          level: "error",
          field: "y",
          columnName: colName,
          reason: `Y column "${colName}" has non-numeric type "${col.type}". Only numeric columns are supported.`,
        });
      }
    });
  }

  if (mapped.series) {
    const col = columnByName.get(mapped.series);
    if (!col) {
      addIssue({
        level: "error",
        field: "series",
        columnName: mapped.series,
        reason: `Group by column "${mapped.series}" does not exist in the query result.`,
      });
    }
  }

  if (mapped.yError) {
    const col = columnByName.get(mapped.yError);
    if (!col) {
      addIssue({
        level: "warning",
        field: "yError",
        columnName: mapped.yError,
        reason: `Error column "${mapped.yError}" does not exist in the query result.`,
      });
    } else if (col.type && !isNumericType(col.type)) {
      addIssue({
        level: "warning",
        field: "yError",
        columnName: mapped.yError,
        reason: `Error column "${mapped.yError}" has non-numeric type "${col.type}".`,
      });
    }
  }

  if (options.seriesOptions) {
    each(options.seriesOptions, (seriesOpt: any, seriesName: string) => {
      if (seriesOpt && seriesOpt.color && !isColorValid(seriesOpt.color)) {
        addIssue({
          level: "warning",
          field: "color",
          columnName: seriesName,
          reason: `Series "${seriesName}" has invalid color "${seriesOpt.color}". Expected a hex value like #RRGGBB.`,
        });
      }
    });
  }

  if (options.color_scheme) {
    addIssue({
      level: "info",
      field: "color",
      reason: `Color scheme: ${options.color_scheme}.`,
    });
  }

  if (options.sortX) {
    if (mapped.x) {
      const col = columnByName.get(mapped.x);
      if (col && col.type && !isNumericType(col.type) && col.type.toLowerCase().indexOf("datetime") < 0 && col.type.toLowerCase().indexOf("string") < 0) {
        addIssue({
          level: "warning",
          field: "sort",
          columnName: mapped.x,
          reason: `Sorting by X may produce unexpected order for column "${mapped.x}" of type "${col.type}".`,
        });
      }
    }
  }

  const hasRightAxisSeries =
    options.seriesOptions &&
    Object.values(options.seriesOptions).some((s: any) => s && s.yAxis === 1);

  if (mapped.series && hasRightAxisSeries) {
    addIssue({
      level: "warning",
      field: "grouping",
      reason:
        "Group by combined with a secondary Y axis can produce unexpected rendering when groups are uneven. Consider using a single Y axis or aligning groups.",
    });
  }

  const stacking = options.series && options.series.stacking;
  const isStacked = stacking === "stack";
  const missingValuesAsZero = !!options.missingValuesAsZero;

  if (isStacked && !missingValuesAsZero) {
    addIssue({
      level: "warning",
      field: "missingValues",
      reason:
        "Stacking is enabled while Missing and NULL values are kept as-is. Stacked series will leave gaps where values are missing.",
    });
  }

  if (options.globalSeriesType === "area" && !missingValuesAsZero) {
    addIssue({
      level: "warning",
      field: "missingValues",
      reason:
        "Area charts may render with gaps or jagged edges when Missing and NULL values are not converted to 0.",
    });
  }

  if (
    options.globalSeriesType !== "column" &&
    options.globalSeriesType !== "line" &&
    options.globalSeriesType !== "area" &&
    isStacked
  ) {
    addIssue({
      level: "warning",
      field: "stacking",
      reason:
        "Stacking has no effect on the current chart type. Only Column, Line, and Area charts support stacking.",
    });
  }

  if (options.series && options.series.percentValues && !isStacked) {
    addIssue({
      level: "info",
      field: "stacking",
      reason:
        "Normalize to percentage is enabled but stacking is disabled. Percentage normalization will have no visible effect.",
    });
  }

  const rightYAxisType =
    isArray(options.yAxis) && options.yAxis[1] ? (options.yAxis[1] as any).type : null;
  if (rightYAxisType === "logarithmic" && !hasRightAxisSeries) {
    addIssue({
      level: "info",
      field: "yAxis",
      reason: "The Right Y Axis is set to logarithmic but no series is currently assigned to it.",
    });
  }

  if (
    options.xAxis &&
    options.xAxis.type === "logarithmic" &&
    mapped.x
  ) {
    const col = columnByName.get(mapped.x);
    if (col && col.type && !isNumericType(col.type)) {
      addIssue({
        level: "error",
        field: "x",
        columnName: mapped.x,
        reason: `X axis is logarithmic but column "${mapped.x}" has non-numeric type "${col.type}".`,
      });
    }
  }

  if (
    isArray(options.yAxis) &&
    options.yAxis[0] &&
    (options.yAxis[0] as any).type === "logarithmic" &&
    !isEmpty(mapped.y)
  ) {
    each(mapped.y, (colName: string) => {
      const col = columnByName.get(colName);
      if (col && col.type && !isNumericType(col.type)) {
        addIssue({
          level: "error",
          field: "y",
          columnName: colName,
          reason: `Left Y axis is logarithmic but column "${colName}" has non-numeric type "${col.type}".`,
        });
      }
    });
  }

  if (
    options.globalSeriesType === "area" &&
    isStacked &&
    options.lineShape === "spline"
  ) {
    addIssue({
      level: "info",
      field: "general",
      reason:
        "Stacked area with spline interpolation may produce visually misleading peaks. Consider linear line shape for stacked areas.",
    });
  }

  const hasBlockingErrors = issues.some(i => i.level === "error");
  return { hasBlockingErrors, issues };
}

export const SUPPORTED_CHART_TYPES_FOR_VALIDATION = ["column", "line", "area"];

export function shouldValidateChart(options: any) {
  return (
    options &&
    SUPPORTED_CHART_TYPES_FOR_VALIDATION.indexOf(options.globalSeriesType) >= 0
  );
}
