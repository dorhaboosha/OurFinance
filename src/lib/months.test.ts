import { expect, it } from "vitest";
import { localDate } from "./dates";
import { addMonths, datesOf, formatMonth, formatMonthShort, monthOf, monthsUntil } from "./months";

it("the current month is Israel's, also when it's still the last one in UTC", () => {
  expect(monthOf(localDate(new Date("2026-12-31T21:59:00Z")))).toBe("2026-12");
  expect(monthOf(localDate(new Date("2026-12-31T22:00:00Z")))).toBe("2027-01");
});

it("moves between months, over years", () => {
  expect(addMonths("2026-12", 1)).toBe("2027-01");
  expect(addMonths("2026-01", -1)).toBe("2025-12");
  const year = monthsUntil("2026-03", 12);
  expect(year).toHaveLength(12);
  expect([year[0], year[9], year[11]]).toEqual(["2025-04", "2026-01", "2026-03"]);
});

it("knows a month's first and last dates", () => {
  expect(datesOf("2026-12")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  expect(datesOf("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
});

it("shows months in Hebrew", () => {
  expect(formatMonth("2026-12")).toBe("דצמבר 2026");
  expect(formatMonthShort("2026-12")).toMatch(/^דצמ/);
});
