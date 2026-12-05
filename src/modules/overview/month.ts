import { appConfig } from "@/config/app.config";
import { type Month, monthOf } from "@/lib/months";

// The month an overview shows (spec 9.3): in the URL, unless it's the current one, so a
// new month becomes the default by itself.

/** The earliest month there can be transactions in. */
export const FIRST_MONTH: Month = monthOf(appConfig.limits.minTransactionDate);

/** The month in a page's search params, or the current one if there's none it can show. */
export function parseMonth(param: string | string[] | undefined, current: Month): Month {
  return typeof param === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(param) &&
    param >= FIRST_MONTH &&
    param <= current
    ? param
    : current;
}

/**
 * The address of an overview that shows this month. With no `current` (it isn't certain),
 * the month is always named.
 */
export function monthHref(pathname: string, month: Month, current: Month | null): string {
  return month === current ? pathname : `${pathname}?month=${month}`;
}
