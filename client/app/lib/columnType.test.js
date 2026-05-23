import {
  ColumnType,
  isNullValue,
  isNumberValue,
  isIntegerValue,
  isDateTimeValue,
  isDateValue,
  isBooleanValue,
  isObjectValue,
  inferValueType,
  inferColumnType,
  convertValueByType,
  normalizeValue,
} from "@/lib/columnType";

describe("ColumnType", () => {
  it("has correct constant values", () => {
    expect(ColumnType.NULL).toBe("null");
    expect(ColumnType.NUMBER).toBe("float");
    expect(ColumnType.INTEGER).toBe("integer");
    expect(ColumnType.DATETIME).toBe("datetime");
    expect(ColumnType.DATE).toBe("date");
    expect(ColumnType.BOOLEAN).toBe("boolean");
    expect(ColumnType.OBJECT).toBe("object");
    expect(ColumnType.STRING).toBe("string");
  });
});

describe("isNullValue", () => {
  it.each([
    [null, true],
    [undefined, true],
    [0, false],
    ["", false],
    [false, false],
    [{}, false],
  ])("isNullValue('%s'). expected '%s'.", (value, expected) => {
    expect(isNullValue(value)).toBe(expected);
  });
});

describe("isNumberValue", () => {
  it.each([
    [123, true],
    [123.45, true],
    ["123", true],
    ["123.45", true],
    ["-100", true],
    ["0", true],
    ["", false],
    ["abc", false],
    ["12a", false],
    [null, false],
    [undefined, false],
  ])("isNumberValue('%s'). expected '%s'.", (value, expected) => {
    expect(isNumberValue(value)).toBe(expected);
  });
});

describe("isIntegerValue", () => {
  it.each([
    [123, true],
    [0, true],
    [-100, true],
    ["123", true],
    ["-456", true],
    [123.45, false],
    ["123.45", false],
    ["abc", false],
    [null, false],
    [undefined, false],
  ])("isIntegerValue('%s'). expected '%s'.", (value, expected) => {
    expect(isIntegerValue(value)).toBe(expected);
  });
});

describe("isDateTimeValue", () => {
  it.each([
    ["2022-01-01T00:00:00", true],
    ["2022-01-01T00:00:00+09:00", true],
    ["2022-01-01T00:00:00.000Z", true],
    ["2022-01-01 00:00:00", true],
    ["2021-01-27T00:00:01.733983944+03:00 stderr F {", false],
    ["2021-01-27Z00:00:00+09:00", false],
    ["2021-01-27", false],
    ["foo bar", false],
    [2022, false],
    [null, false],
    ["", false],
  ])("isDateTimeValue('%s'). expected '%s'.", (value, expected) => {
    expect(isDateTimeValue(value)).toBe(expected);
  });
});

describe("isDateValue", () => {
  it.each([
    ["2022-01-01", true],
    ["2021-12-31", true],
    ["2022-01-01T00:00:00", false],
    ["2022-01-01 00:00:00", false],
    ["not-a-date", false],
    ["foo bar", false],
    [2022, false],
    [null, false],
    ["", false],
  ])("isDateValue('%s'). expected '%s'.", (value, expected) => {
    expect(isDateValue(value)).toBe(expected);
  });
});

describe("isBooleanValue", () => {
  it.each([
    [true, true],
    [false, true],
    ["true", true],
    ["false", true],
    ["0", true],
    ["1", true],
    ["TRUE", true],
    ["False", true],
    ["yes", false],
    ["no", false],
    [null, false],
    [undefined, false],
    [1, false],
    [0, false],
  ])("isBooleanValue('%s'). expected '%s'.", (value, expected) => {
    expect(isBooleanValue(value)).toBe(expected);
  });
});

describe("isObjectValue", () => {
  it.each([
    [{}, true],
    [{ a: 1 }, true],
    [[], false],
    ["string", false],
    [123, false],
    [null, false],
    [undefined, false],
  ])("isObjectValue('%s'). expected '%s'.", (value, expected) => {
    expect(isObjectValue(value)).toBe(expected);
  });
});

describe("inferValueType", () => {
  it.each([
    [null, ColumnType.NULL],
    [undefined, ColumnType.NULL],
    [123, ColumnType.INTEGER],
    [123.45, ColumnType.NUMBER],
    ["123", ColumnType.INTEGER],
    ["123.45", ColumnType.NUMBER],
    ["2022-01-01T00:00:00", ColumnType.DATETIME],
    ["2022-01-01", ColumnType.DATE],
    ["hello", ColumnType.STRING],
    [true, ColumnType.BOOLEAN],
    [false, ColumnType.BOOLEAN],
    [{ key: "value" }, ColumnType.OBJECT],
  ])("inferValueType('%s'). expected '%s'.", (value, expected) => {
    expect(inferValueType(value)).toBe(expected);
  });
});

describe("inferColumnType", () => {
  it("returns string for empty array", () => {
    expect(inferColumnType([])).toBe(ColumnType.STRING);
  });

  it("returns string for all null values", () => {
    expect(inferColumnType([null, null, null])).toBe(ColumnType.STRING);
  });

  it("returns integer for all integer values", () => {
    expect(inferColumnType([1, 2, 3])).toBe(ColumnType.INTEGER);
  });

  it("returns float for all float values", () => {
    expect(inferColumnType([1.1, 2.2, 3.3])).toBe(ColumnType.NUMBER);
  });

  it("promotes integer+float to float", () => {
    expect(inferColumnType([1, 2.5, 3])).toBe(ColumnType.NUMBER);
  });

  it("promotes date+datetime to datetime", () => {
    expect(inferColumnType(["2022-01-01", "2022-01-02T00:00:00"])).toBe(ColumnType.DATETIME);
  });

  it("handles null values gracefully", () => {
    expect(inferColumnType([1, null, 3])).toBe(ColumnType.INTEGER);
  });

  it("returns string for mixed string and number", () => {
    expect(inferColumnType([1, "abc", 3])).toBe(ColumnType.STRING);
  });

  it("returns string for object values", () => {
    expect(inferColumnType([{ a: 1 }, { b: 2 }])).toBe(ColumnType.STRING);
  });

  it("returns boolean for all boolean values", () => {
    expect(inferColumnType([true, false, true])).toBe(ColumnType.BOOLEAN);
  });

  it("returns string for mixed boolean and string", () => {
    expect(inferColumnType([true, "false", true])).toBe(ColumnType.STRING);
  });

  it("returns string for mixed datetime and string", () => {
    expect(inferColumnType(["2022-01-01T00:00:00", "abc"])).toBe(ColumnType.STRING);
  });
});

describe("convertValueByType", () => {
  it("returns null for null/undefined", () => {
    expect(convertValueByType(null, ColumnType.INTEGER)).toBeNull();
    expect(convertValueByType(undefined, ColumnType.NUMBER)).toBeNull();
  });

  it("converts to integer", () => {
    expect(convertValueByType("123", ColumnType.INTEGER)).toBe(123);
    expect(convertValueByType(456, ColumnType.INTEGER)).toBe(456);
    expect(convertValueByType("abc", ColumnType.INTEGER)).toBeNull();
  });

  it("converts to float", () => {
    expect(convertValueByType("123.45", ColumnType.NUMBER)).toBe(123.45);
    expect(convertValueByType(456.78, ColumnType.NUMBER)).toBe(456.78);
  });

  it("converts boolean string", () => {
    expect(convertValueByType("true", ColumnType.BOOLEAN)).toBe(true);
    expect(convertValueByType("false", ColumnType.BOOLEAN)).toBe(false);
    expect(convertValueByType("1", ColumnType.BOOLEAN)).toBe(true);
    expect(convertValueByType("0", ColumnType.BOOLEAN)).toBe(false);
  });

  it("converts object to JSON string", () => {
    expect(convertValueByType({ a: 1 }, ColumnType.OBJECT)).toBe('{"a":1}');
  });
});

describe("normalizeValue", () => {
  it("returns null for null/undefined", () => {
    expect(normalizeValue(null, ColumnType.DATETIME)).toBeNull();
    expect(normalizeValue(undefined, ColumnType.DATE)).toBeNull();
  });

  it("formats datetime values", () => {
    const result = normalizeValue("2022-01-01T12:30:00", ColumnType.DATETIME, "DD/MM/YYYY HH:mm");
    expect(result).toBe("01/01/2022 12:30");
  });

  it("formats date values", () => {
    const result = normalizeValue("2022-01-01", ColumnType.DATE, "DD/MM/YYYY");
    expect(result).toBe("01/01/2022");
  });

  it("returns value as-is for non-date types", () => {
    expect(normalizeValue(123, ColumnType.NUMBER)).toBe(123);
    expect(normalizeValue("abc", ColumnType.STRING)).toBe("abc");
  });
});
