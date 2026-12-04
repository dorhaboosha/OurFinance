import { z } from "zod";
import { appConfig } from "@/config/app.config";
import { type LocalDate, isLocalDate } from "@/lib/dates";
import type { TransactionView } from "./types";

// What "all transactions" shows (spec 12): the tab, filters, sorting and how far down the
// list goes. All of it is in the URL, so a refresh keeps it, and a link can open the
// screen already filtered: use listHref().

export const LIST_SORTS = ["date-desc", "date-asc", "amount-desc", "amount-asc"] as const;

/** Every field is what the URL has; "" is no filter. */
export type ListQuery = {
  tab: "mine" | "shared";
  sort: (typeof LIST_SORTS)[number];
  type: "" | "EXPENSE" | "INCOME";
  /** In the "mine" tab only: the other one has just shared transactions. */
  scope: "" | "PERSONAL" | "SHARED";
  category: string;
  method: string;
  from: LocalDate | "";
  to: LocalDate | "";
  /** Searched for in the description. */
  q: string;
  /** The last transaction already shown (positionOf): "show more" continues after it. */
  until: string;
};

const FILTERS = ["type", "scope", "category", "method", "from", "to", "q"] as const;

// Anything the URL shouldn't have is ignored, as if it weren't there.
const id = z
  .string()
  .regex(/^[\w-]{1,64}$/)
  .catch("");
const date = z
  .string()
  .refine((value) => isLocalDate(value) && value >= appConfig.limits.minTransactionDate)
  .catch("");

const schema = z.object({
  tab: z.enum(["mine", "shared"]).catch("mine"),
  sort: z.enum(LIST_SORTS).catch("date-desc"),
  type: z.enum(["", "EXPENSE", "INCOME"]).catch(""),
  scope: z.enum(["", "PERSONAL", "SHARED"]).catch(""),
  category: id,
  method: id,
  from: date,
  to: date,
  // Normalized as descriptions are when saved. Postgres text can't hold a NUL character.
  q: z
    .string()
    .transform((text) => text.replaceAll("\0", "").normalize("NFC").trim())
    .transform((text) => text.slice(0, appConfig.limits.descriptionMaxLength))
    .catch(""),
  until: z
    .string()
    .refine((value) => parsePosition(value) !== null)
    .catch(""),
});

/** The query in a page's search params. */
export function parseListQuery(
  params: Record<string, string | string[] | undefined> = {},
): ListQuery {
  const query = schema.parse(params);
  if (query.tab === "shared") query.scope = "";
  if (query.from && query.to && query.from > query.to) {
    [query.from, query.to] = [query.to, query.from];
  }
  return query;
}

/** The address that shows this query; what's left out is the default. */
export function listHref(query: Partial<ListQuery>): string {
  const defaults = parseListQuery();
  const params = new URLSearchParams();
  for (const key of Object.keys(defaults) as (keyof ListQuery)[]) {
    const value = query[key];
    if (value !== undefined && value !== defaults[key]) params.set(key, value);
  }
  return params.size > 0 ? `/transactions?${params}` : "/transactions";
}

/** The same list with every filter off. The tab and the sorting stay. */
export function withoutFilters(query: ListQuery): ListQuery {
  const cleared = { ...query, until: "" };
  for (const filter of FILTERS) cleared[filter] = "";
  return cleared;
}

export function isFiltered(query: ListQuery): boolean {
  return FILTERS.some((filter) => query[filter] !== "");
}

/**
 * Another tab, with the filters that mean the same there: not the scope, and not the
 * payment method, which can be one the other tab doesn't offer.
 */
export function inTab(query: ListQuery, tab: ListQuery["tab"]): ListQuery {
  return { ...query, tab, scope: "", method: "", until: "" };
}

/**
 * A transaction's place in the list, whatever the sorting. Its values rather than its id
 * alone, so the place stays even if the transaction is changed or deleted.
 */
export type Position = Pick<TransactionView, "date" | "amountAgorot" | "createdAt" | "id">;

export function positionOf({ date, amountAgorot, createdAt, id }: Position): string {
  return [date, amountAgorot, createdAt.getTime(), id].join("_");
}

export function parsePosition(value: string): Position | null {
  const match = /^(\d{4}-\d{2}-\d{2})_(\d{1,9})_(\d{1,13})_([\w-]{1,64})$/.exec(value);
  if (!match || !isLocalDate(match[1]) || match[1] < appConfig.limits.minTransactionDate) {
    return null;
  }
  return {
    date: match[1],
    amountAgorot: Number(match[2]),
    createdAt: new Date(Number(match[3])),
    id: match[4],
  };
}
