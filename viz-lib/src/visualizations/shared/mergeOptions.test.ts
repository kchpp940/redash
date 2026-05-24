import { deepMerge, deepMergeWithReplace } from "./mergeOptions";

describe("deepMerge", () => {
  it("replaces arrays entirely instead of merging by index", () => {
    const result = deepMerge(
      {},
      { yAxis: [{ type: "linear" }, { type: "linear", opposite: true }] },
      { yAxis: [{ type: "log" }] }
    );
    expect(result.yAxis).toEqual([{ type: "log" }]);
    expect(result.yAxis.length).toBe(1);
  });

  it("deep-merges nested objects", () => {
    const result = deepMerge({}, { legend: { enabled: true, placement: "right" } }, { legend: { placement: "below" } });
    expect(result.legend).toEqual({ enabled: true, placement: "below" });
  });

  it("replaces a nested value with null", () => {
    const result = deepMerge({}, { legend: { enabled: true } }, { legend: null });
    expect(result.legend).toBeNull();
  });

  it("skips undefined values so upstream defaults persist", () => {
    const result = deepMerge({}, { showDataLabels: true, globalSeriesType: "pie" }, { showDataLabels: undefined });
    expect(result.showDataLabels).toBe(true);
    expect(result.globalSeriesType).toBe("pie");
  });

  it("adds new keys from later sources", () => {
    const result = deepMerge({}, { a: 1 }, { b: 2 }, { c: 3 });
    expect(result).toEqual({ a: 1, b: 2, c: 3 });
  });

  it("does not mutate input objects", () => {
    const a = { nested: { x: 1 } };
    const b = { nested: { y: 2 } };
    deepMerge({}, a, b);
    expect(a.nested).toEqual({ x: 1 });
    expect(b.nested).toEqual({ y: 2 });
  });

  it("replaces a primitive with an object in a later source", () => {
    const result = deepMerge({}, { a: 1 }, { a: { b: 2 } });
    expect(result.a).toEqual({ b: 2 });
  });

  it("replaces an object with a primitive in a later source", () => {
    const result = deepMerge({}, { a: { b: 1 } }, { a: 2 });
    expect(result.a).toBe(2);
  });
});

describe("deepMergeWithReplace", () => {
  it("replaces whitelisted top-level keys entirely", () => {
    const merge = deepMergeWithReplace(["columnMapping"]);
    const result = merge(
      {},
      { columnMapping: { a: "x", b: "y" }, legend: { enabled: true } },
      { columnMapping: { a: "x" }, legend: { placement: "below" } }
    );
    expect(result.columnMapping).toEqual({ a: "x" });
    expect(result.legend).toEqual({ enabled: true, placement: "below" });
  });

  it("falls back to deep merge when the whitelist is empty", () => {
    const merge = deepMergeWithReplace([]);
    const result = merge({}, { yAxis: [{ type: "linear" }] }, { yAxis: [{ type: "log" }] });
    expect(result.yAxis).toEqual([{ type: "log" }]);
  });

  it("does not deep-merge values inside a whitelisted key", () => {
    const merge = deepMergeWithReplace(["seriesOptions"]);
    const result = merge(
      {},
      { seriesOptions: { col1: { type: "column", zIndex: 0 }, col2: { type: "column", zIndex: 1 } } },
      { seriesOptions: { col1: { zIndex: 5 } } }
    );
    expect(result.seriesOptions).toEqual({ col1: { zIndex: 5 } });
  });
});

describe("diffFromDefaults", () => {
  it("returns only values that differ from defaults", () => {
    const defaults = { showDataLabels: false, legend: { enabled: true, placement: "right" } };
    const merged = { showDataLabels: true, legend: { enabled: true, placement: "below" } };
    expect(diffFromDefaults(defaults, merged)).toEqual({
      showDataLabels: true,
      legend: { placement: "below" },
    });
  });

  it("removes scalar values that equal their defaults", () => {
    const defaults = { showDataLabels: false };
    const merged = { showDataLabels: false };
    expect(diffFromDefaults(defaults, merged)).toEqual({});
  });

  it("keeps keys that exist only in merged (dynamic fields)", () => {
    const defaults = { globalSeriesType: "column" };
    const merged = { globalSeriesType: "column", columns: [{ name: "a" }] };
    expect(diffFromDefaults(defaults, merged)).toEqual({ columns: [{ name: "a" }] });
  });

  it("replaces nested objects only where children differ", () => {
    const defaults = { legend: { enabled: true, placement: "auto", traceorder: "normal" } };
    const merged = { legend: { enabled: true, placement: "below", traceorder: "normal" } };
    expect(diffFromDefaults(defaults, merged)).toEqual({ legend: { placement: "below" } });
  });

  it("replaces arrays entirely when they differ from defaults", () => {
    const defaults = { yAxis: [{ type: "linear" }, { type: "linear", opposite: true }] };
    const merged = { yAxis: [{ type: "log" }] };
    expect(diffFromDefaults(defaults, merged)).toEqual({ yAxis: [{ type: "log" }] });
  });

  it("removes arrays when they equal defaults (by JSON comparison)", () => {
    const defaults = { yAxis: [{ type: "linear" }] };
    const merged = { yAxis: [{ type: "linear" }] };
    expect(diffFromDefaults(defaults, merged)).toEqual({});
  });

  it("handles null values correctly — null in both defaults and merged is removed", () => {
    const defaults = { classify: null };
    const merged = { classify: null };
    expect(diffFromDefaults(defaults, merged)).toEqual({});
  });

  it("handles null override — null in merged overrides non-null default", () => {
    const defaults = { classify: "col" };
    const merged = { classify: null };
    expect(diffFromDefaults(defaults, merged)).toEqual({ classify: null });
  });

  it("does not mutate the input objects", () => {
    const defaults = { a: { b: 1 } };
    const merged = { a: { b: 2 } };
    diffFromDefaults(defaults, merged);
    expect(defaults).toEqual({ a: { b: 1 } });
    expect(merged).toEqual({ a: { b: 2 } });
  });

  it("skips undefined values in merged (key exists but value is undefined)", () => {
    const defaults = { showDataLabels: false };
    const merged = { showDataLabels: undefined };
    expect(diffFromDefaults(defaults, merged)).toEqual({});
  });
});
