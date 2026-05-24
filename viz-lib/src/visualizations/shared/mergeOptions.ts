import { isPlainObject, isArray, isNil, map } from "lodash";
import { getDefaultFormatOptions, getColumnsOptions } from "./columnUtils";

function isMergeableObject(val: any): boolean {
  return isPlainObject(val) && !isArray(val);
}

/**
 * Custom deep merge that replaces arrays entirely (instead of merging by index
 * like lodash.merge). This prevents partial array defaults from "bleeding through"
 * into user-saved configuration, which was a common source of bugs when different
 * visualization types used different merge strategies.
 *
 * Rules:
 * - Plain objects are merged recursively
 * - Arrays are replaced entirely (user's array wins, no index merging)
 * - Primitives are replaced
 * - null/undefined sources are skipped
 * - Source objects are never mutated
 *
 * Example: with defaults = { yAxis: [{type:"linear"}, {type:"linear",opposite:true}] }
 * and options  = { yAxis: [{type:"log"}] }
 * Result:       { yAxis: [{type:"log"}] }   (user's array replaces, not merges)
 * lodash.merge: { yAxis: [{type:"log"}, {type:"linear",opposite:true}] }  (second axis bleeds through)
 */
export function deepMerge(target: any, ...sources: any[]): any {
  if (!sources.length) return target;
  const source = sources.shift();

  if (isNil(source)) {
    return deepMerge(target, ...sources);
  }

  if (isMergeableObject(target) && isMergeableObject(source)) {
    const result: any = { ...target };
    for (const key of Object.keys(source)) {
      const sourceVal = source[key];
      if (sourceVal === undefined) continue;

      if (isMergeableObject(sourceVal)) {
        result[key] = deepMerge(target[key] || {}, sourceVal);
      } else {
        result[key] = sourceVal;
      }
    }
    return deepMerge(result, ...sources);
  }

  return deepMerge(source, ...sources);
}

/**
 * Deep merge variant that replaces certain top-level keys entirely instead of
 * recursively merging them.
 *
 * Use this for flat dictionary-style fields (e.g. `columnMapping`) where a
 * deep merge of the inner values would cause stale keys to leak from the
 * previous state.
 *
 * @param replaceKeys  Top-level keys whose values should be replaced wholesale
 *                     rather than recursively merged.
 *
 * Example:
 *   deepMergeWithReplace(['columnMapping'])(
 *     { columnMapping: { a: 'x', b: 'y' }, legend: { enabled: true } },
 *     { columnMapping: { a: 'x' },              legend: { placement: 'below' } }
 *   )
 *   // => { columnMapping: { a: 'x' }, legend: { enabled: true, placement: 'below' } }
 *   // columnMapping is REPLACED (stale 'b' key removed); legend is deep-merged
 */
export function deepMergeWithReplace(replaceKeys: string[] = []): (target: any, ...sources: any[]) => any {
  return (target: any, ...sources: any[]) => {
    if (!sources.length) return target;
    const source = sources.shift();

    if (isNil(source)) {
      return deepMergeWithReplace(replaceKeys)(target, ...sources);
    }

    if (isMergeableObject(target) && isMergeableObject(source)) {
      const result: any = { ...target };
      for (const key of Object.keys(source)) {
        const sourceVal = source[key];
        if (sourceVal === undefined) continue;

        if (replaceKeys.indexOf(key) >= 0) {
          // Whitelisted keys: replace entirely, do not recurse
          result[key] = sourceVal;
        } else if (isMergeableObject(sourceVal)) {
          result[key] = deepMergeWithReplace(replaceKeys)(target[key] || {}, sourceVal);
        } else {
          result[key] = sourceVal;
        }
      }
      return deepMergeWithReplace(replaceKeys)(result, ...sources);
    }

    return deepMergeWithReplace(replaceKeys)(source, ...sources);
  };
}

/**
 * Extract user-modified options by comparing the full merged result against the
 * static defaults.  Only values that differ from defaults are returned; values
 * equal to defaults are dropped so that future default changes take effect
 * on previously-saved visualizations.
 *
 * Rules:
 * - Scalars that match the default are removed
 * - Objects are recursed; if all children match defaults the object is removed
 * - Arrays are compared by reference (JSON.stringify); if they differ the
 *   whole array is kept
 * - Keys present only in `merged` (dynamic fields like `columns`) are kept
 * - Keys present only in `defaults` are ignored
 *
 * Example:
 *   defaults = { showDataLabels: false, legend: { enabled: true, placement: "right" } }
 *   merged   = { showDataLabels: true,  legend: { enabled: true, placement: "below" } }
 *   result   = { showDataLabels: true,  legend: { placement: "below" } }
 *   // legend.enabled matches the default → removed; showDataLabels and placement differ → kept
 */
export function diffFromDefaults(defaults: Record<string, any>, merged: Record<string, any>): Record<string, any> {
  const result: Record<string, any> = {};
  for (const key of Object.keys(merged)) {
    const mergedVal = merged[key];
    const defaultVal = defaults[key];

    if (!(key in defaults)) {
      // Key only exists in merged (dynamic field like `columns`) → keep it
      if (mergedVal !== undefined) {
        result[key] = mergedVal;
      }
      continue;
    }

    if (isNil(mergedVal) && isNil(defaultVal)) {
      continue;
    }

    if (isMergeableObject(mergedVal) && isMergeableObject(defaultVal)) {
      const diff = diffFromDefaults(defaultVal, mergedVal);
      if (Object.keys(diff).length > 0) {
        result[key] = diff;
      }
    } else if (isArray(mergedVal) || isArray(defaultVal)) {
      if (JSON.stringify(mergedVal) !== JSON.stringify(defaultVal)) {
        result[key] = mergedVal;
      }
    } else {
      if (mergedVal !== defaultVal) {
        result[key] = mergedVal;
      }
    }
  }
  return result;
}

/**
 * Unified column options merging.
 * Uses the existing getColumnsOptions (which handles column reordering and
 * merging saved settings) and overlays default format options (dateTimeFormat,
 * numberFormat, image templates, link templates, etc.) per column.
 *
 * This is shared by Table and Details visualizations which previously had
 * identical column-merging logic duplicated.
 */
export function mergeColumnOptions(
  columns: any[],
  savedColumns: any[],
  extraFields: Record<string, any> = {}
): any[] {
  return map(getColumnsOptions(columns, savedColumns, extraFields), col => ({
    ...getDefaultFormatOptions(col),
    ...col,
  }));
}

export interface MergeOptionsConfig {
  /** Static default options for the visualization */
  defaults: Record<string, any>;
  /** User-saved options from the visualization config */
  options: Record<string, any>;
  /** Context data (columns, etc.) passed to dynamicDefaults and postMerge */
  context?: { columns?: any[]; [key: string]: any };
  /**
   * Function that receives the raw user options and returns additional defaults
   * that depend on user choices (e.g., showDataLabels for pie charts).
   * These are applied BEFORE user options, so user settings override them.
   */
  dynamicDefaults?: (rawOptions: Record<string, any>) => Record<string, any>;
  /**
   * Final transformation applied after all merging is complete.
   * Use this for backward compatibility, validation, or special field handling.
   */
  postMerge?: (merged: Record<string, any>, context?: any) => Record<string, any>;
  /** If set, apply unified column formatting merge to this top-level field */
  columnsField?: string;
  /** Extra config passed to the column formatter (allowSearch, alignContent, etc.) */
  columnsConfig?: {
    extraFields?: Record<string, any>;
    allowSearch?: boolean;
    alignContent?: string;
  };
}

/**
 * Unified options merging function for all visualizations.
 *
 * Merge order (later entries override earlier ones):
 *   1. defaults              — static default configuration
 *   2. dynamicDefaults       — derived from user choices (e.g., chart type)
 *   3. options               — user-saved configuration (highest priority)
 *
 * After merging:
 *   - If columnsField is set, column formatting is applied
 *   - postMerge hook runs for backward compat / validation
 *
 * All merging uses deepMerge (objects deep-merged, arrays replaced).
 */
export function mergeOptions(config: MergeOptionsConfig): any {
  const { defaults, options, context, dynamicDefaults, postMerge, columnsField, columnsConfig } = config;

  // Build the merge chain: defaults -> dynamicDefaults -> options
  // User options always have the highest priority
  let result: any;

  if (dynamicDefaults) {
    const dynDefaults = dynamicDefaults(options || {});
    result = deepMerge({}, defaults, dynDefaults, options || {});
  } else {
    result = deepMerge({}, defaults, options || {});
  }

  // Apply unified column formatting
  if (columnsField && context?.columns) {
    const extraFields = {
      ...(columnsConfig?.extraFields || {}),
    };
    if (columnsConfig?.allowSearch !== undefined) {
      extraFields.allowSearch = columnsConfig.allowSearch;
    }
    if (columnsConfig?.alignContent !== undefined) {
      extraFields.alignContent = columnsConfig.alignContent;
    }
    result[columnsField] = mergeColumnOptions(context.columns, result[columnsField], extraFields);
  }

  // Post-merge hook
  if (postMerge) {
    result = postMerge(result, context);
  }

  return result;
}