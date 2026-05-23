import React from "react";
import enzyme from "enzyme";

import { createTextFormatter, createDateTimeFormatter, createBooleanFormatter, createNumberFormatter } from "./value-format";
import { visualizationsSettings, updateVisualizationsSettings } from "@/visualizations/visualizationsSettings";

function renderToText(jsx: any) {
  if (React.isValidElement(jsx)) {
    const wrapper = enzyme.mount(<div>{jsx}</div>);
    return wrapper.text();
  }
  return jsx;
}

describe("lib -> value-format", () => {
  const originalSettings = { ...visualizationsSettings };

  afterEach(() => {
    updateVisualizationsSettings(originalSettings);
  });

  describe("createTextFormatter", () => {
    test("renders null via NullValueComponent using visualizationsSettings.nullValue", () => {
      updateVisualizationsSettings({ nullValue: "null" });
      const format = createTextFormatter(false);
      expect(renderToText(format(null))).toBe("null");
    });

    test("serializes nested objects to JSON (matching backend json.dumps)", () => {
      const format = createTextFormatter(false);
      expect(format({ a: 1, b: "x" })).toBe('{"a":1,"b":"x"}');
      expect(format([1, 2, 3])).toBe("[1,2,3]");
    });

    test("serializes nested objects to JSON when highlightLinks is enabled", () => {
      const format = createTextFormatter(true);
      expect(format({ a: 1 })).toBe('{"a":1}');
    });

    test("keeps strings untouched", () => {
      const format = createTextFormatter(false);
      expect(format("hello")).toBe("hello");
    });
  });

  describe("createBooleanFormatter", () => {
    test("renders null via NullValueComponent", () => {
      updateVisualizationsSettings({ nullValue: "null" });
      const format = createBooleanFormatter(["false", "true"]);
      expect(renderToText(format(null))).toBe("null");
    });

    test("renders undefined/empty as empty string", () => {
      const format = createBooleanFormatter(["false", "true"]);
      expect(format(undefined)).toBe("");
    });

    test("uses booleanValues when provided", () => {
      const format = createBooleanFormatter(["no", "yes"]);
      expect(format(false)).toBe("no");
      expect(format(true)).toBe("yes");
    });

    test("falls back to lowercase true/false when values are invalid", () => {
      const format = createBooleanFormatter(null);
      expect(format(false)).toBe("false");
      expect(format(true)).toBe("true");
    });
  });

  describe("createDateTimeFormatter", () => {
    test("renders null via NullValueComponent", () => {
      updateVisualizationsSettings({ nullValue: "null" });
      const format = createDateTimeFormatter("DD/MM/YY HH:mm");
      expect(renderToText(format(null))).toBe("null");
    });

    test("renders empty string as empty (not NaN)", () => {
      const format = createDateTimeFormatter("DD/MM/YY");
      expect(format("")).toBe("");
    });

    test("formats ISO date using the backend-aligned format", () => {
      const format = createDateTimeFormatter("DD/MM/YY");
      expect(format("2019-05-26T12:39:23.026Z")).toBe("26/05/19");
    });

    test("falls back to toString when no format and value is string", () => {
      const format = createDateTimeFormatter("");
      expect(format("not-a-date")).toBe("not-a-date");
    });

    test("serializes nested objects to JSON when no format", () => {
      const format = createDateTimeFormatter("");
      expect(format({ a: 1 })).toBe('{"a":1}');
    });
  });

  describe("createNumberFormatter", () => {
    test("renders null as empty string by default", () => {
      const format = createNumberFormatter("0,0.00", false);
      expect(format(null)).toBe("");
    });

    test("renders null via NullValueComponent when canReturnHTMLElement is true", () => {
      updateVisualizationsSettings({ nullValue: "null" });
      const format = createNumberFormatter("0,0.00", true);
      expect(renderToText(format(null))).toBe("null");
    });

    test("serializes nested objects to JSON when no format", () => {
      const format = createNumberFormatter("", false);
      expect(format({ a: 1 })).toBe('{"a":1}');
    });
  });
});
