import { describe, expect, test } from "@jest/globals";

import {
  getLocalDateISO,
  parseLocalDate,
} from "@/src/utils/dateUtils";

describe("getLocalDateISO", () => {
  test.each([
    { year: 2026, month: 1, day: 9, expected: "2026-01-09" },
    { year: 2024, month: 2, day: 29, expected: "2024-02-29" },
    { year: 2027, month: 1, day: 1, expected: "2027-01-01" },
  ])(
    "formats local calendar fields as $expected",
    ({ year, month, day, expected }) => {
      const date = new Date(year, month - 1, day, 0, 30);

      expect(getLocalDateISO(date)).toBe(expected);
    },
  );

  test("throws when the Date is invalid", () => {
    expect(() => getLocalDateISO(new Date(NaN))).toThrow(
      "Cannot format an invalid date.",
    );
  });
});

describe("parseLocalDate", () => {
  test.each([
    { input: "2024-02-29", year: 2024, month: 2, day: 29 },
    { input: "2026-03-29", year: 2026, month: 3, day: 29 },
    { input: "2026-10-25", year: 2026, month: 10, day: 25 },
    { input: "2026-12-31", year: 2026, month: 12, day: 31 },
  ])(
    "parses $input as a local calendar date",
    ({ input, year, month, day }) => {
      const date = parseLocalDate(input);

      expect(date).not.toBeNull();

      if (date === null) {
        throw new Error(`Expected ${input} to parse successfully.`);
      }

      expect(date.getFullYear()).toBe(year);
      expect(date.getMonth()).toBe(month - 1);
      expect(date.getDate()).toBe(day);
      expect(getLocalDateISO(date)).toBe(input);
    },
  );

  test.each([
    "",
    "2026-1-09",
    "2026-01-9",
    "2026-02-29",
    "2026-04-31",
    "2026-00-10",
    "2026-13-01",
    "2026-01-00",
    "2026-01-09T00:00:00Z",
    " 2026-01-09 ",
  ])("rejects invalid or incomplete date %p", (input) => {
    expect(parseLocalDate(input)).toBeNull();
  });
});