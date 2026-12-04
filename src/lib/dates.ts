import { Temporal } from "temporal-polyfill";
import { appConfig } from "@/config/app.config";

// Dates (spec 4.5). A transaction's date is a date only; "today" is always Israel's,
// never the server's (Vercel runs in UTC) or the phone's.

/** A calendar date, "YYYY-MM-DD". These compare correctly as strings. */
export type LocalDate = string;

/** True for a real calendar date in "YYYY-MM-DD" form (rejects 2026-02-30). */
export function isLocalDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  try {
    Temporal.PlainDate.from(value, { overflow: "reject" });
    return true;
  } catch {
    return false;
  }
}

/** The date in the app's time zone at a moment; by default, today. */
export function localDate(at: Date = new Date()): LocalDate {
  return Temporal.Instant.fromEpochMilliseconds(at.getTime())
    .toZonedDateTimeISO(appConfig.timeZone)
    .toPlainDate()
    .toString();
}

/**
 * Value for a Postgres DATE column. Prisma reads and writes DATE as a JS Date at UTC
 * midnight, so the date is taken from the UTC fields, never from local time.
 */
export function dateToDb(date: LocalDate): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

export function dateFromDb(value: Date): LocalDate {
  return value.toISOString().slice(0, 10);
}

/** A date as shown: "1.11.2026". */
export function formatDate(date: LocalDate): string {
  return new Intl.DateTimeFormat(appConfig.intlLocale, { timeZone: "UTC" }).format(dateToDb(date));
}

/** A moment as shown, in Israel's time: "1.11.2026, 18:05". */
export function formatDateTime(at: Date): string {
  return new Intl.DateTimeFormat(appConfig.intlLocale, {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: appConfig.timeZone,
  }).format(at);
}
