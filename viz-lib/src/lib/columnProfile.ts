import { each, isNil, isNumber, uniqBy, countBy, sortBy, take, min, max, filter, keys as lodashKeys } from "lodash";
import moment from "moment";

export const DEFAULT_SAMPLE_THRESHOLD = 10000;
export const DEFAULT_SAMPLE_SIZE = 10000;

export type ColumnProfile = {
  name: string;
  type: string;
  total: number;
  scannedRows: number;
  sampled: boolean;
  nullCount: number;
  nullRatio: number;
  uniqueCount: number;
  uniqueRatio: number;
  range: { min: number; max: number } | null;
  topValues: Array<{ value: string; count: number; ratio: number }>;
  suggestedRole: "dimension" | "metric" | "dimension_or_metric";
};

// ---------------------------------------------------------------------------
// Sampling: systematic (every k-th row) for large datasets
// ---------------------------------------------------------------------------
function sampleRows(rows: any[], sampleSize: number): { sample: any[]; sampled: boolean } {
  if (rows.length <= sampleSize) {
    return { sample: rows, sampled: false };
  }
  const step = rows.length / sampleSize;
  const sample: any[] = [];
  for (let i = 0; i < sampleSize; i++) {
    const idx = Math.floor(i * step);
    if (idx < rows.length) {
      sample.push(rows[idx]);
    }
  }
  return { sample, sampled: true };
}

// ---------------------------------------------------------------------------
// Core computation (works on already-sampled rows)
// ---------------------------------------------------------------------------
function computeProfilesInternal(
  columns: Array<{ name: string; type?: string }>,
  sampledRows: any[],
  totalRows: number,
  scannedRows: number,
  isSampled: boolean
): ColumnProfile[] {
  return columns.map((col) => {
    const columnName = col.name;
    const columnType = col.type || "string";

    let nullCount = 0;
    const nonNullValues: any[] = [];

    each(sampledRows, (row) => {
      const v = row[columnName];
      if (isNil(v) || v === "") {
        nullCount += 1;
      } else {
        nonNullValues.push(v);
      }
    });

    const nullRatio = scannedRows === 0 ? 0 : nullCount / scannedRows;
    const uniqueCount = uniqBy(nonNullValues, (v) => (moment.isMoment(v) ? v.valueOf() : v)).length;

    const numericValues = filter(nonNullValues, (v) => isNumber(v));
    const isNumeric =
      columnType === "float" ||
      columnType === "integer" ||
      numericValues.length === nonNullValues.length;

    const range =
      isNumeric && numericValues.length > 0
        ? { min: min(numericValues) as number, max: max(numericValues) as number }
        : null;

    const valueCounts = countBy(nonNullValues, (v) =>
      moment.isMoment(v) ? v.format() : String(v)
    );
    const sortedCounts = sortBy(
      lodashKeys(valueCounts).map((k) => ({ value: k, count: valueCounts[k] })),
      (i) => -i.count
    );
    // topValues ratios are relative to the scanned (sampled) set when sampled
    const topValues = take(sortedCounts, 5).map((i) => ({
      value: i.value,
      count: i.count,
      ratio: scannedRows === 0 ? 0 : i.count / scannedRows,
    }));

    let suggestedRole: "dimension" | "metric" | "dimension_or_metric" = "dimension";
    if (isNumeric) {
      suggestedRole = uniqueCount === scannedRows ? "dimension_or_metric" : "metric";
    } else if (uniqueCount === scannedRows) {
      suggestedRole = "dimension";
    } else if (uniqueCount / Math.max(scannedRows, 1) > 0.5) {
      suggestedRole = "dimension";
    } else {
      suggestedRole = "dimension";
    }

    return {
      name: columnName,
      type: columnType,
      total: totalRows,
      scannedRows,
      sampled: isSampled,
      nullCount,
      nullRatio,
      uniqueCount,
      uniqueRatio: scannedRows === 0 ? 0 : uniqueCount / scannedRows,
      range,
      topValues,
      suggestedRole,
    };
  });
}

// ---------------------------------------------------------------------------
// Cache: module-level LRU-like store keyed by signature
// ---------------------------------------------------------------------------
const PROFILE_CACHE = new Map<string, ColumnProfile[]>();
const CACHE_MAX = 20;

function signature(
  columns: Array<{ name: string; type?: string }>,
  rowCount: number,
  cacheKey?: string
): string {
  const colSig = columns.map((c) => `${c.name}:${c.type || "string"}`).join("|");
  return `${cacheKey || "default"}||${colSig}||${rowCount}`;
}

function cacheGet(key: string): ColumnProfile[] | undefined {
  const val = PROFILE_CACHE.get(key);
  if (val) {
    // refresh order
    PROFILE_CACHE.delete(key);
    PROFILE_CACHE.set(key, val);
  }
  return val;
}

function cacheSet(key: string, profiles: ColumnProfile[]) {
  if (PROFILE_CACHE.has(key)) {
    PROFILE_CACHE.delete(key);
  } else if (PROFILE_CACHE.size >= CACHE_MAX) {
    // evict oldest (first key)
    const firstKey = PROFILE_CACHE.keys().next().value;
    if (firstKey !== undefined) {
      PROFILE_CACHE.delete(firstKey);
    }
  }
  PROFILE_CACHE.set(key, profiles);
}

// ---------------------------------------------------------------------------
// Public API: compute with sampling + cache
// ---------------------------------------------------------------------------
export function computeColumnProfiles(
  columns: Array<{ name: string; type?: string }> = [],
  rows: any[] = [],
  options: { sampleThreshold?: number; sampleSize?: number; cacheKey?: string } = {}
): ColumnProfile[] {
  if (!columns || columns.length === 0 || !rows || rows.length === 0) {
    return [];
  }

  const sampleThreshold = options.sampleThreshold ?? DEFAULT_SAMPLE_THRESHOLD;
  const sampleSize = options.sampleSize ?? DEFAULT_SAMPLE_SIZE;

  const sig = signature(columns, rows.length, options.cacheKey);
  const cached = cacheGet(sig);
  if (cached) {
    return cached;
  }

  const { sample, sampled } = sampleRows(rows, sampleSize);
  const scannedRows = sample.length;
  const profiles = computeProfilesInternal(columns, sample, rows.length, scannedRows, sampled);

  cacheSet(sig, profiles);
  return profiles;
}

// ---------------------------------------------------------------------------
// Helper: convert to name-keyed map
// ---------------------------------------------------------------------------
export function columnProfilesToMap(
  profiles: ColumnProfile[]
): Record<string, ColumnProfile> {
  const map: Record<string, ColumnProfile> = {};
  each(profiles, (p) => {
    if (p && p.name) {
      map[p.name] = p;
    }
  });
  return map;
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------
export function formatPercent(v: number | null | undefined): string {
  if (v == null || isNaN(v)) {
    return "-";
  }
  return `${(v * 100).toFixed(1)}%`;
}

export function formatNumber(v: number | string | null | undefined): string {
  if (v == null || isNaN(v as number)) {
    return "-";
  }
  if (typeof v === "number") {
    if (Math.abs(v) >= 1000) {
      return v.toLocaleString(undefined, { maximumFractionDigits: 2 });
    }
    return v.toString();
  }
  return String(v);
}

export const ROLE_LABEL: Record<string, string> = {
  dimension: "维度",
  metric: "指标",
  dimension_or_metric: "维度/指标",
};
