import { describe, expect, it } from "vitest";
import { dateFromDb, dateToDb, formatDate, formatDateTime, isLocalDate, localDate } from "./dates";

describe("localDate", () => {
  it.each([
    // Winter (UTC+2) and summer (UTC+3): after midnight in Israel, still yesterday in UTC.
    ["2026-12-31T21:59:00Z", "2026-12-31"],
    ["2026-12-31T22:00:00Z", "2027-01-01"],
    ["2026-07-31T20:59:00Z", "2026-07-31"],
    ["2026-07-31T21:00:00Z", "2026-08-01"],
  ])("at %s is %s in Israel", (instant, date) => {
    expect(localDate(new Date(instant))).toBe(date);
  });
});

it("checks real calendar dates only", () => {
  expect(isLocalDate("2028-02-29")).toBe(true);
  for (const bad of ["2026-02-29", "2026-2-1", "01/02/2026", "", "2026-13-01"]) {
    expect(isLocalDate(bad), bad).toBe(false);
  }
});

it("keeps the date through the database's type", () => {
  expect(dateFromDb(dateToDb("2026-11-01"))).toBe("2026-11-01");
});

it("shows dates and moments the Israeli way, in Israel's time", () => {
  expect(formatDate("2026-11-01")).toBe("1.11.2026");
  expect(formatDateTime(new Date("2026-12-31T22:05:00Z"))).toMatch(/^1\.1\.2027, 0?0:05$/);
});
