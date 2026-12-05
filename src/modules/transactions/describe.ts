import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { Named, TransactionChanges, TransactionSnapshot } from "./history";

// How a saved transaction and its changes read (spec 13.2, 14.2): the same words in the
// change history and in a notification. Names of categories and payment methods are as
// they were then; members have their current name (spec 3.5).

/** Looks up a message in messages.transactionHistory, as next-intl's t() does. */
export type Translate = (key: string, values?: Record<string, string | number>) => string;

type Field = keyof TransactionSnapshot;

/** In the order of the transaction's page. */
export const FIELDS: readonly Field[] = [
  "amountAgorot",
  "type",
  "date",
  "category",
  "scope",
  "paidByKey",
  "paymentMethod",
  "description",
];

export function describeValue(
  field: Field,
  value: unknown,
  t: Translate,
  nameOf: (memberKey: string) => string,
): string {
  switch (field) {
    case "amountAgorot":
      return formatMoney(value as number);
    case "type":
      return t("typeName", { type: value as string });
    case "date":
      return formatDate(value as string);
    case "scope":
      return t("scopeName", { scope: value as string });
    case "paidByKey":
      return nameOf(value as string);
    case "category":
    case "paymentMethod":
      return (value as Named).name;
    case "description":
      return (value as string | null) ?? t("none");
  }
}

/** "סכום: 300.00 ₪ ← 350.00 ₪", one for each field that changed. */
export function describeChanges(
  changes: TransactionChanges,
  t: Translate,
  nameOf: (memberKey: string) => string,
): string[] {
  return FIELDS.flatMap((field) => {
    const change = changes[field];
    if (!change) return [];
    const from = describeValue(field, change.from, t, nameOf);
    const to = describeValue(field, change.to, t, nameOf);
    return [t("change", { field: t(`fields.${field}`), from, to })];
  });
}

/** The fields given, in one line: "350.00 ₪ · סופר · 1.11.2026". A missing description is left out. */
export function describeTransaction(
  snapshot: TransactionSnapshot,
  fields: readonly Field[],
  t: Translate,
  nameOf: (memberKey: string) => string,
): string {
  return fields
    .filter((field) => snapshot[field] !== null)
    .map((field) => describeValue(field, snapshot[field], t, nameOf))
    .join(" · ");
}
