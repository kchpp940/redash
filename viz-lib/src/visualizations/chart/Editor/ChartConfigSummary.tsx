import React from "react";
import Alert from "antd/lib/alert";
import { map, each } from "lodash";
import { EditorPropTypes } from "@/visualizations/prop-types";
import {
  getMappedColumns,
  validateChartConfig,
  shouldValidateChart,
  type ValidationIssue,
  type ValidationResult,
} from "../validation";

type WarningLevel = "info" | "warning" | "error";

interface WarningItem {
  level: WarningLevel;
  message: React.ReactNode;
}

function describeMissingValues(options: any) {
  return options.missingValuesAsZero ? "Convert to 0" : "Keep (hide)";
}

function describeStacking(options: any) {
  if (options.series && options.series.stacking === "stack") {
    return options.series.percentValues ? "Stacked (normalized)" : "Stacked";
  }
  return "Disabled";
}

function describeSort(options: any) {
  if (options.sortX && options.reverseX) {
    return "Sorted (reversed)";
  }
  if (options.sortX) {
    return "Sorted";
  }
  if (options.reverseX) {
    return "Unsorted, reversed";
  }
  return "Unsorted";
}

function describeColorScheme(options: any) {
  return options.color_scheme || "Default";
}

function buildWarnings(
  options: any,
  validation: ValidationResult
): WarningItem[] {
  const warnings: WarningItem[] = [];
  if (!shouldValidateChart(options)) {
    return warnings;
  }

  each(validation.issues, issue => {
    warnings.push({
      level: issue.level === "error" ? "error" : issue.level === "warning" ? "warning" : "info",
      message: <span>{issue.reason}</span>,
    });
  });

  return warnings;
}

function issueForField(validation: ValidationResult, field: ValidationIssue["field"]) {
  return validation.issues.find(i => i.field === field);
}

function issueForColumn(
  validation: ValidationResult,
  field: ValidationIssue["field"],
  colName: string
) {
  return validation.issues.find(i => i.field === field && i.columnName === colName);
}

function renderColumnValue(
  colName: string | null | undefined,
  issue?: ValidationIssue
) {
  if (!colName) {
    return <span className="chart-config-summary__missing">Not set</span>;
  }
  if (issue) {
    return (
      <span
        className={
          issue.level === "error"
            ? "chart-config-summary__invalid"
            : "chart-config-summary__warn"
        }
        title={issue.reason}>
        {colName}
      </span>
    );
  }
  return <span>{colName}</span>;
}

export default function ChartConfigSummary({ options, data }: any) {
  if (!shouldValidateChart(options)) {
    return null;
  }

  const mapped = getMappedColumns(options);
  const validation = validateChartConfig(options, data);
  const warnings = buildWarnings(options, validation);

  const xIssue = issueForField(validation, "x");

  const yValue = (() => {
    if (!mapped.y || mapped.y.length === 0) {
      return <span className="chart-config-summary__missing">None</span>;
    }
    return (
      <span>
        {mapped.y.length} {mapped.y.length === 1 ? "column" : "columns"} (
        {mapped.y.map((colName: string, idx: number) => {
          const yIssue = issueForColumn(validation, "y", colName);
          return (
            <span key={colName}>
              {idx > 0 ? ", " : null}
              {yIssue ? (
                <span
                  className={
                    yIssue.level === "error"
                      ? "chart-config-summary__invalid"
                      : "chart-config-summary__warn"
                  }
                  title={yIssue.reason}>
                  {colName}
                </span>
              ) : (
                colName
              )}
            </span>
          );
        })}
        )
      </span>
    );
  })();

  const seriesIssue = issueForField(validation, "series");

  const summaryItems = [
    {
      label: "Chart Type",
      value: (options.globalSeriesType || "").replace(/^./, (c: string) => c.toUpperCase()),
    },
    {
      label: "X Column",
      value: renderColumnValue(mapped.x, xIssue),
    },
    {
      label: "Y Columns",
      value: yValue,
    },
    {
      label: "Group by",
      value: mapped.series ? renderColumnValue(mapped.series, seriesIssue) : "—",
    },
    {
      label: "Sort",
      value: describeSort(options),
    },
    {
      label: "Stacking",
      value: describeStacking(options),
    },
    {
      label: "Missing / NULL",
      value: describeMissingValues(options),
    },
    {
      label: "Color Scheme",
      value: describeColorScheme(options),
    },
    {
      label: "Orientation",
      value: options.swappedAxes ? "Horizontal" : "Vertical",
    },
  ];

  return (
    <div
      className={
        validation.hasBlockingErrors
          ? "chart-config-summary chart-config-summary--has-errors"
          : "chart-config-summary"
      }
      data-test="Chart.ConfigSummary">
      <div className="chart-config-summary__title" data-test="Chart.ConfigSummary.Title">
        Configuration Summary
        {validation.hasBlockingErrors && (
          <span className="chart-config-summary__title-badge" data-test="Chart.ConfigSummary.Blocked">
            Must fix before saving
          </span>
        )}
      </div>
      <div className="chart-config-summary__grid">
        {map(summaryItems, ({ label, value }) => (
          <div key={label} className="chart-config-summary__item">
            <div className="chart-config-summary__item-label">{label}</div>
            <div className="chart-config-summary__item-value">{value}</div>
          </div>
        ))}
      </div>

      {warnings.length > 0 && (
        <div className="chart-config-summary__warnings" data-test="Chart.ConfigSummary.Warnings">
          {map(warnings, (w, i) => (
            <Alert
              key={i}
              type={w.level}
              showIcon
              message={w.message}
              className="chart-config-summary__alert"
              data-test={`Chart.ConfigSummary.Warning.${i}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

ChartConfigSummary.propTypes = EditorPropTypes;
