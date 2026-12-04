import { Temporal } from "temporal-polyfill";
import { appConfig } from "@/config/app.config";
import { type LocalDate, dateToDb } from "./dates";

/** A calendar month, "YYYY-MM". These compare correctly as strings. */
export type Month = string;

export function monthOf(date: LocalDate): Month {
  return date.slice(0, 7);
}

export function addMonths(month: Month, months: number): Month {
  return Temporal.PlainYearMonth.from(month).add({ months }).toString();
}

/** The months up to this one, the oldest first. */
export function monthsUntil(last: Month, count: number): Month[] {
  return Array.from({ length: count }, (_, index) => addMonths(last, index - count + 1));
}

/** The month's first and last dates. */
export function datesOf(month: Month): { from: LocalDate; to: LocalDate } {
  const { daysInMonth } = Temporal.PlainYearMonth.from(month);
  return { from: `${month}-01`, to: `${month}-${daysInMonth}` };
}

function format(month: Month, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(appConfig.intlLocale, { ...options, timeZone: "UTC" }).format(
    dateToDb(`${month}-01`),
  );
}

/** A month as shown: "דצמבר 2026". */
export function formatMonth(month: Month): string {
  return format(month, { month: "long", year: "numeric" });
}

/** Its short name, for a chart's axis: "דצמ׳". */
export function formatMonthShort(month: Month): string {
  return format(month, { month: "short" });
}
