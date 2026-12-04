import type { TransactionScope } from "./types";
import type { TransactionData } from "./validation";

// Who a transaction belongs to (spec 3.4). One rule: a personal transaction always
// belongs to whoever saves it as personal. Nothing the browser sends can say otherwise.

export type OwnedTransactionData = TransactionData & { ownerKey: string | null };

/**
 * Sets the owner: for a personal transaction, the signed-in member, who is also the one
 * who paid or received; a shared one has no owner, and keeps the chosen member.
 */
export function withOwner(data: TransactionData, userKey: string): OwnedTransactionData {
  return data.scope === "PERSONAL"
    ? { ...data, ownerKey: userKey, paidByKey: userKey }
    : { ...data, ownerKey: null };
}

/** The history event a save records (spec 13.2); none while the transaction stays personal. */
export function editAction(
  before: TransactionScope,
  after: TransactionScope,
): "UPDATE" | "SHARE" | "UNSHARE" | null {
  if (before === "SHARED") return after === "SHARED" ? "UPDATE" : "UNSHARE";
  return after === "SHARED" ? "SHARE" : null;
}
