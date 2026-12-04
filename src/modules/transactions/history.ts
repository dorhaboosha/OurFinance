import type { TransactionScope, TransactionType } from "./types";

// What a history event keeps (spec 13.2, 21.5): categories and payment methods with
// their name as it was; members as keys, since their current name is always shown
// (spec 3.5).

export type Named = { id: string; name: string };

export type TransactionSnapshot = {
  type: TransactionType;
  amountAgorot: number;
  date: string;
  category: Named;
  scope: TransactionScope;
  paidByKey: string;
  paymentMethod: Named;
  description: string | null;
};

type Value = string | number | null | Named;

/** For each field that changed, its value before and after. */
export type TransactionChanges = Partial<
  Record<keyof TransactionSnapshot, { from: Value; to: Value }>
>;

/** A history event: an edit has the changes, every other action the whole transaction. */
export type HistoryEvent = { id: string; actorKey: string; occurredAt: Date } & (
  | { action: "UPDATE"; changes: TransactionChanges; snapshot: null }
  | {
      action: "CREATE" | "SHARE" | "UNSHARE" | "DELETE";
      changes: null;
      snapshot: TransactionSnapshot;
    }
);

/** Just the snapshot's fields, whatever else the object has. */
export function snapshotOf(source: TransactionSnapshot): TransactionSnapshot {
  const named = ({ id, name }: Named) => ({ id, name });
  return {
    type: source.type,
    amountAgorot: source.amountAgorot,
    date: source.date,
    category: named(source.category),
    scope: source.scope,
    paidByKey: source.paidByKey,
    paymentMethod: named(source.paymentMethod),
    description: source.description,
  };
}

/**
 * What changed between two snapshots. A category or payment method that was only renamed
 * is the same one, so it isn't a change.
 */
export function changesBetween(
  before: TransactionSnapshot,
  after: TransactionSnapshot,
): TransactionChanges {
  const identity = (value: Value) =>
    typeof value === "object" && value !== null ? value.id : value;
  const changes: TransactionChanges = {};
  for (const field of Object.keys(before) as (keyof TransactionSnapshot)[]) {
    if (identity(before[field]) !== identity(after[field])) {
      changes[field] = { from: before[field], to: after[field] };
    }
  }
  return changes;
}
