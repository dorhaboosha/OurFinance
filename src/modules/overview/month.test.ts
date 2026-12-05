import { expect, it } from "vitest";
import { monthHref, parseMonth } from "./month";

it("shows a month there can be transactions in, or the current one", () => {
  for (const month of ["2020-01", "2026-03", "2026-12"]) {
    expect(parseMonth(month, "2026-12")).toBe(month);
  }
  const others = [undefined, "", "2019-12", "2027-01", "2026-13", "2026-1", "x", ["2026-03", "x"]];
  for (const param of others) {
    expect(parseMonth(param, "2026-12"), String(param)).toBe("2026-12");
  }
});

it("leaves the current month out of the address, so the default moves on with it", () => {
  expect(monthHref("/shared", "2026-11", "2026-12")).toBe("/shared?month=2026-11");
  expect(monthHref("/shared", "2026-12", "2026-12")).toBe("/shared");
  expect(monthHref("/shared", "2026-12", null)).toBe("/shared?month=2026-12");
});
