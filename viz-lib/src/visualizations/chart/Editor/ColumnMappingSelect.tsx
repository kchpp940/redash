import { isString, map, uniq, flatten, filter, sortBy, keys, reduce } from "lodash";
import React, { useMemo } from "react";
import { Section, Select } from "@/components/visualizations/editor";
import ColumnProfileBadge from "../../shared/components/ColumnProfileBadge";
import { ColumnProfile, columnProfilesToMap } from "@/lib/columnProfile";

const MappingTypes = {
  x: { label: "X Column", primaryRoles: ["dimension", "dimension_or_metric"] },
  y: { label: "Y Columns", multiple: true, primaryRoles: ["metric", "dimension_or_metric"] },
  series: { label: "Group by", primaryRoles: ["dimension", "dimension_or_metric"] },
  yError: { label: "Errors column", primaryRoles: ["metric", "dimension_or_metric"] },
  size: { label: "Bubble Size Column", primaryRoles: ["metric", "dimension_or_metric"] },
  zVal: { label: "Color Column", primaryRoles: ["metric", "dimension_or_metric"] },
};

const SwappedMappingTypes = {
  ...MappingTypes,
  x: { ...MappingTypes.x, label: "Y Column" },
  y: { ...MappingTypes.y, label: "X Columns", multiple: true },
};

const GROUP_LABELS = {
  primary: "推荐",
  secondary: "其他字段",
};

type OwnProps = {
  value?: string | string[];
  availableColumns?: string[];
  type?: any; // TODO: PropTypes.oneOf(keys(MappingTypes))
  onChange?: (...args: any[]) => any;
  columnProfiles?: ColumnProfile[];
};

const columnMappingSelectDefaultProps = {
  value: null,
  availableColumns: [],
  type: null,
  onChange: () => {},
  columnProfiles: [],
};

type Props = OwnProps & typeof columnMappingSelectDefaultProps;

function sortColumns(cols: string[], profileMap: Record<string, ColumnProfile>, primaryRoles: string[]) {
  return sortBy(cols, [
    c => {
      const p = profileMap[c];
      // selected columns first
      return 0;
    },
    c => {
      const p = profileMap[c];
      if (!p) return 2;
      return primaryRoles.indexOf(p.suggestedRole) === -1 ? 1 : 0;
    },
    c => c.toLowerCase(),
  ]);
}

function groupColumns(
  cols: string[],
  profileMap: Record<string, ColumnProfile>,
  primaryRoles: string[]
) {
  const sorted = sortColumns(cols, profileMap, primaryRoles);
  const groups = reduce(
    sorted,
    (acc: { primary: string[]; secondary: string[] }, c: string) => {
      const p = profileMap[c];
      const role = p ? p.suggestedRole : "unknown";
      if (primaryRoles.indexOf(role) !== -1) {
        acc.primary.push(c);
      } else {
        acc.secondary.push(c);
      }
      return acc;
    },
    { primary: [], secondary: [] }
  );
  return groups;
}

export default function ColumnMappingSelect({
  value,
  availableColumns,
  type,
  onChange,
  areAxesSwapped,
  columnProfiles,
}: Props) {
  const rawOptions = filter(uniq(flatten([availableColumns, value])), v => isString(v) && v !== "");

  const profileMap = useMemo(() => columnProfilesToMap(columnProfiles || []), [columnProfiles]);

  // this swaps the ui, as the data will be swapped on render
  const mappingType = !areAxesSwapped ? MappingTypes[type] : SwappedMappingTypes[type];
  const { label, multiple, primaryRoles } = mappingType || { label: "Column", primaryRoles: [] };

  const hasProfiles = columnProfiles && columnProfiles.length > 0;
  const grouped = useMemo(
    () => (hasProfiles ? groupColumns(rawOptions, profileMap, primaryRoles || []) : { primary: [], secondary: rawOptions }),
    [rawOptions, profileMap, primaryRoles, hasProfiles]
  );

  const renderOption = (c: string) => (
    // @ts-expect-error ts-migrate(2339) FIXME: Property 'Option' does not exist on type '({ class... Remove this comment to the next line
    <Select.Option key={c} value={c} data-test={`Chart.ColumnMapping.${type}.${c}`}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <span>{c}</span>
        {profileMap[c] && <ColumnProfileBadge profile={profileMap[c]} compact />}
      </span>
      {/* @ts-expect-error ts-migrate(2339) FIXME: Property 'Option' does not exist on type '({ class... Remove this comment to the next line */}
    </Select.Option>
  );

  return (
    // @ts-expect-error ts-migrate(2745) FIXME: This JSX tag's 'children' prop expects type 'never... Remove this comment to the next line
    <Section>
      <Select
        label={label}
        data-test={`Chart.ColumnMapping.${type}`}
        mode={multiple ? "multiple" : "default"}
        allowClear
        showSearch
        placeholder={multiple ? "Choose columns..." : "Choose column..."}
        value={value || undefined}
        // @ts-expect-error ts-migrate(2349) FIXME: This expression is not callable.
        onChange={(column: any) => onChange(column || null, type)}>
        {hasProfiles && grouped.primary.length > 0 && (
          // @ts-expect-error ts-migrate(2339) FIXME: Property 'OptGroup' does not exist on type '({ cl... Remove this comment to the next line
          <Select.OptGroup key="primary" label={GROUP_LABELS.primary}>
            {map(grouped.primary, renderOption)}
            {/* @ts-expect-error ts-migrate(2339) FIXME: Property 'OptGroup' does not exist on type '({ cl... Remove this comment to the next line */}
          </Select.OptGroup>
        )}
        {(grouped.secondary.length > 0 || !hasProfiles) && (
          // @ts-expect-error ts-migrate(2339) FIXME: Property 'OptGroup' does not exist on type '({ cl... Remove this comment to the next line
          <Select.OptGroup key="secondary" label={hasProfiles ? GROUP_LABELS.secondary : undefined}>
            {map(grouped.secondary, renderOption)}
            {/* @ts-expect-error ts-migrate(2339) FIXME: Property 'OptGroup' does not exist on type '({ cl... Remove this comment to the next line */}
          </Select.OptGroup>
        )}
      </Select>
    </Section>
  );
}

ColumnMappingSelect.defaultProps = columnMappingSelectDefaultProps;

ColumnMappingSelect.MappingTypes = MappingTypes;
