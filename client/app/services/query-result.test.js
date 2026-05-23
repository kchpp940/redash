import { isDateTime, isDate, isNumberValue, isIntegerValue, inferValueType, inferColumnType } from "@/services/query-result";

describe("query-result type inference re-exports", () => {
  describe("isDateTime", () => {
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
    ])("isDateTime('%s'). expected '%s'.", (value, expected) => {
      expect(isDateTime(value)).toBe(expected);
    });
  });

  describe("isDate", () => {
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
    ])("isDate('%s'). expected '%s'.", (value, expected) => {
      expect(isDate(value)).toBe(expected);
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

  describe("inferValueType", () => {
    it.each([
      [null, "null"],
      [undefined, "null"],
      [123, "integer"],
      [123.45, "float"],
      ["123", "integer"],
      ["123.45", "float"],
      ["2022-01-01T00:00:00", "datetime"],
      ["2022-01-01", "date"],
      ["hello", "string"],
      [true, "boolean"],
      [false, "boolean"],
      [{ key: "value" }, "object"],
    ])("inferValueType('%s'). expected '%s'.", (value, expected) => {
      expect(inferValueType(value)).toBe(expected);
    });
  });

  describe("inferColumnType", () => {
    it("returns string for empty array", () => {
      expect(inferColumnType([])).toBe("string");
    });

    it("returns string for all null values", () => {
      expect(inferColumnType([null, null, null])).toBe("string");
    });

    it("returns integer for all integer values", () => {
      expect(inferColumnType([1, 2, 3])).toBe("integer");
    });

    it("returns float for all float values", () => {
      expect(inferColumnType([1.1, 2.2, 3.3])).toBe("float");
    });

    it("promotes integer+float to float", () => {
      expect(inferColumnType([1, 2.5, 3])).toBe("float");
    });

    it("promotes date+datetime to datetime", () => {
      expect(inferColumnType(["2022-01-01", "2022-01-02T00:00:00"])).toBe("datetime");
    });

    it("handles null values gracefully", () => {
      expect(inferColumnType([1, null, 3])).toBe("integer");
    });

    it("returns string for mixed string and number", () => {
      expect(inferColumnType([1, "abc", 3])).toBe("string");
    });

    it("returns string for object values", () => {
      expect(inferColumnType([{ a: 1 }, { b: 2 }])).toBe("string");
    });

    it("returns boolean for all boolean values", () => {
      expect(inferColumnType([true, false, true])).toBe("boolean");
    });

    it("returns string for mixed boolean and string", () => {
      expect(inferColumnType([true, "false", true])).toBe("string");
    });
  });
});
