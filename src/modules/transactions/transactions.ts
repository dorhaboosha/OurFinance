import "server-only";
import type { AuditAction, Prisma } from "@/generated/prisma/client";
import { dateFromDb, dateToDb } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { bumpRevision } from "@/modules/data-state/revision";
import { listMembers } from "@/modules/members/members";
import { notifyPartner } from "@/modules/notifications/notifications";
import {
  type HistoryEvent,
  type Named,
  type TransactionChanges,
  type TransactionSnapshot,
  changesBetween,
  snapshotOf,
} from "./history";
import { type OwnedTransactionData, editAction, withOwner } from "./ownership";
import type { FormOptions, TransactionView } from "./types";
import type { TransactionData, TransactionFieldErrors } from "./validation";
import { visibleTo } from "./visibility";

// Transactions (spec 4, 5, 13). Every function takes the signed-in member's key, and
// reaches only what that member may see. A save, its history event, the other member's
// notification and the revision are one database transaction, locking in this order: the
// transaction, its category, its payment method, and data_state last.

export type TransactionFailure =
  /** A field doesn't fit the database: the category or payment method was turned off. */
  | { ok: false; reason: "invalid"; errors: TransactionFieldErrors }
  /** Changed by someone else since it was loaded (spec 5.5): now at `version`. */
  | { ok: false; reason: "stale"; version: number }
  /** Deleted, never there, or not this member's to see: all the same from outside. */
  | { ok: false; reason: "notFound" }
  /** It was shared, and the other member made it personal. */
  | { ok: false; reason: "noLongerShared" };

export type SaveResult = { ok: true; id: string } | TransactionFailure;

export const VIEW_SELECT = {
  id: true,
  type: true,
  amountAgorot: true,
  transactionDate: true,
  category: { select: { id: true, name: true, isActive: true } },
  scope: true,
  paidByKey: true,
  paymentMethod: { select: { id: true, name: true, isActive: true } },
  description: true,
  createdByKey: true,
  createdAt: true,
  version: true,
} satisfies Prisma.TransactionSelect;

export function toView({
  transactionDate,
  ...row
}: Prisma.TransactionGetPayload<{ select: typeof VIEW_SELECT }>): TransactionView {
  return { ...row, date: dateFromDb(transactionDate) };
}

/** A transaction the member may see, or null. */
export async function getTransaction(userKey: string, id: string): Promise<TransactionView | null> {
  const row = await prisma.transaction.findFirst({
    where: { id, ...visibleTo(userKey) },
    select: VIEW_SELECT,
  });
  return row && toView(row);
}

/** Why a transaction the member can't see is gone, for a form still open on it (spec 28). */
export type GoneReason = "notFound" | "noLongerShared";

/** For a transaction getTransaction didn't find: why, as a save would say. */
export function whyGoneFor(userKey: string, id: string): Promise<GoneReason> {
  return whyGone(prisma, userKey, id);
}

/**
 * A transaction's change history, newest first (spec 13.2): for whoever may see the
 * transaction. One that was never shared has none.
 */
export async function getHistory(userKey: string, id: string): Promise<HistoryEvent[]> {
  const rows = await prisma.transactionAuditEvent.findMany({
    where: { transactionId: id, transaction: visibleTo(userKey) },
    select: {
      id: true,
      action: true,
      actorKey: true,
      occurredAt: true,
      changes: true,
      snapshot: true,
    },
    orderBy: { occurredAt: "desc" },
  });
  // Written only by recordEvent, below.
  return rows as HistoryEvent[];
}

/**
 * What the form offers (spec 5.3): active categories, and the active payment methods of
 * both members, since a shared transaction can be paid by either (spec 7.2).
 */
export async function getFormOptions(userKey: string): Promise<FormOptions> {
  const order = [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }];
  const [members, categories, paymentMethods] = await Promise.all([
    listMembers(),
    prisma.category.findMany({
      where: { isActive: true },
      select: { id: true, name: true, type: true, isActive: true },
      orderBy: order,
    }),
    prisma.paymentMethod.findMany({
      where: { isActive: true },
      select: { id: true, name: true, memberKey: true, isActive: true },
      orderBy: order,
    }),
  ]);
  return { userKey, members, categories, paymentMethods };
}

export async function createTransaction(
  userKey: string,
  input: TransactionData,
): Promise<SaveResult> {
  const data = withOwner(input, userKey);
  return prisma.$transaction(async (tx) => {
    const references = await lockReferences(tx, data);
    if (!references.ok) return references;
    const { id } = await tx.transaction.create({
      data: { ...columnsOf(data), createdByKey: userKey },
      select: { id: true },
    });
    if (data.scope === "SHARED") {
      await recordChange(tx, id, userKey, "CREATE", snapshotAfter(data, references));
    }
    await bumpRevision(tx);
    return { ok: true as const, id };
  });
}

/**
 * Saves an edit made from `expectedVersion`. Also how a transaction becomes shared or
 * personal (spec 3.4). Saving without changing anything writes nothing.
 */
export async function updateTransaction(
  userKey: string,
  id: string,
  expectedVersion: number,
  input: TransactionData,
): Promise<SaveResult> {
  const data = withOwner(input, userKey);
  return prisma.$transaction(async (tx) => {
    const found = await lockTransaction(tx, userKey, id, expectedVersion);
    if (!found.ok) return found;
    const references = await lockReferences(tx, data, found.transaction);
    if (!references.ok) return references;

    const before = snapshotOf(found.transaction);
    const after = snapshotAfter(data, references);
    const changes = changesBetween(before, after);
    if (Object.keys(changes).length === 0) return { ok: true as const, id };

    await tx.transaction.update({
      where: { id },
      data: { ...columnsOf(data), version: { increment: 1 } },
    });
    const action = editAction(before.scope, after.scope);
    if (action === "UPDATE") await recordChange(tx, id, userKey, action, after, changes);
    if (action === "SHARE") await recordChange(tx, id, userKey, action, after);
    // As it was while shared: what it is from now on is the owner's own business, and the
    // other member sees this event if it's ever shared again.
    if (action === "UNSHARE") await recordChange(tx, id, userKey, action, before);
    await bumpRevision(tx);
    return { ok: true as const, id };
  });
}

/** Deletes a transaction (spec 13.3): it stays in the database, and shows nowhere. */
export async function deleteTransaction(
  userKey: string,
  id: string,
  expectedVersion: number,
): Promise<SaveResult> {
  return prisma.$transaction(async (tx) => {
    const found = await lockTransaction(tx, userKey, id, expectedVersion);
    if (!found.ok) return found;
    await tx.transaction.update({
      where: { id },
      data: { deletedAt: new Date(), deletedByKey: userKey, version: { increment: 1 } },
    });
    if (found.transaction.scope === "SHARED") {
      await recordChange(tx, id, userKey, "DELETE", snapshotOf(found.transaction));
    }
    await bumpRevision(tx);
    return { ok: true as const, id };
  });
}

/** Locks a transaction to change it, if the member may see it and it's still `expectedVersion`. */
async function lockTransaction(
  tx: Prisma.TransactionClient,
  userKey: string,
  id: string,
  expectedVersion: number,
): Promise<{ ok: true; transaction: TransactionView } | TransactionFailure> {
  await tx.$queryRaw`SELECT id FROM "transaction" WHERE id = ${id} FOR UPDATE`;
  const row = await tx.transaction.findFirst({
    where: { id, ...visibleTo(userKey) },
    select: VIEW_SELECT,
  });
  if (!row) return { ok: false, reason: await whyGone(tx, userKey, id) };
  if (row.version !== expectedVersion) return { ok: false, reason: "stale", version: row.version };
  return { ok: true, transaction: toView(row) };
}

/**
 * "No longer shared" only for a transaction that the other member made personal, which
 * this member therefore knew. One that never was shared is simply not found, so nothing
 * tells that it exists. The answer stays the same if it's deleted later: that is already
 * the owner's own business.
 */
async function whyGone(
  tx: Prisma.TransactionClient,
  userKey: string,
  id: string,
): Promise<GoneReason> {
  const lastEvent = await tx.transactionAuditEvent.findFirst({
    where: { transactionId: id },
    orderBy: { occurredAt: "desc" },
    select: { action: true, actorKey: true },
  });
  return lastEvent?.action === "UNSHARE" && lastEvent.actorKey !== userKey
    ? "noLongerShared"
    : "notFound";
}

type References = { ok: true; category: Named; paymentMethod: Named };

/**
 * The category and payment method, locked so neither is turned off before the save is
 * done. Each must fit the transaction, and be active or the one it already has (spec 5.4).
 */
async function lockReferences(
  tx: Prisma.TransactionClient,
  data: OwnedTransactionData,
  saved?: TransactionView,
): Promise<References | TransactionFailure> {
  const [category] = await tx.$queryRaw<(Named & { isActive: boolean })[]>`
    SELECT id, name, "isActive" FROM category
    WHERE id = ${data.categoryId} AND type = ${data.type}::"TransactionType" FOR SHARE`;
  const [paymentMethod] = await tx.$queryRaw<(Named & { isActive: boolean })[]>`
    SELECT id, name, "isActive" FROM payment_method
    WHERE id = ${data.paymentMethodId} AND "memberKey" = ${data.paidByKey} FOR SHARE`;

  const errors: TransactionFieldErrors = {};
  if (!category || !(category.isActive || category.id === saved?.category.id)) {
    errors.categoryId = "categoryUnavailable";
  }
  if (!paymentMethod || !(paymentMethod.isActive || paymentMethod.id === saved?.paymentMethod.id)) {
    errors.paymentMethodId = "paymentMethodUnavailable";
  }
  return Object.keys(errors).length > 0
    ? { ok: false, reason: "invalid", errors }
    : { ok: true, category, paymentMethod };
}

function columnsOf({ date, ...data }: OwnedTransactionData) {
  return {
    type: data.type,
    amountAgorot: data.amountAgorot,
    transactionDate: dateToDb(date),
    categoryId: data.categoryId,
    scope: data.scope,
    ownerKey: data.ownerKey,
    paidByKey: data.paidByKey,
    paymentMethodId: data.paymentMethodId,
    description: data.description,
  };
}

function snapshotAfter(data: OwnedTransactionData, references: References): TransactionSnapshot {
  return snapshotOf({ ...data, ...references });
}

/**
 * A change to a shared transaction: its history event (an edit, given its changes, keeps
 * them; every other action the whole transaction), and the other member's notification,
 * which keeps both (spec 14.2).
 */
async function recordChange(
  tx: Prisma.TransactionClient,
  transactionId: string,
  actorKey: string,
  action: AuditAction,
  transaction: TransactionSnapshot,
  changes: TransactionChanges | null = null,
) {
  await tx.transactionAuditEvent.create({
    data: {
      transactionId,
      actorKey,
      action,
      ...(changes ? { changes } : { snapshot: transaction }),
    },
  });
  await notifyPartner(tx, { transactionId, actorKey, action, content: { transaction, changes } });
}
