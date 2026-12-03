import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isUniqueViolation } from "@/lib/prisma-errors";
import { bumpRevision } from "@/modules/data-state/revision";
import {
  NAMED_ITEM_SELECT,
  type NamedItem,
  type NamedItemFailure,
  type NamedItemResult,
} from "@/modules/named-items/types";

// Payment methods (spec 7): names only, each user's own. A user manages only their own
// list; every function here takes the signed-in member's key and touches nothing else.
// Never deleted: turned off instead. Every change raises the revision last.

/** The member's payment methods in creation order, active and inactive. */
export async function listPaymentMethods(memberKey: string): Promise<NamedItem[]> {
  return prisma.paymentMethod.findMany({
    where: { memberKey },
    select: NAMED_ITEM_SELECT,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
}

/** Adds a payment method at the end of the member's list. */
export async function createPaymentMethod(
  memberKey: string,
  draft: { name: string; normalizedName: string },
): Promise<NamedItemResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      const last = await tx.paymentMethod.aggregate({
        where: { memberKey },
        _max: { sortOrder: true },
      });
      const item = await tx.paymentMethod.create({
        data: {
          memberKey,
          name: draft.name,
          normalizedName: draft.normalizedName,
          sortOrder: (last._max.sortOrder ?? -1) + 1,
        },
        select: NAMED_ITEM_SELECT,
      });
      await bumpRevision(tx);
      return { ok: true as const, item };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const existing = await prisma.paymentMethod.findUnique({
      where: { memberKey_normalizedName: { memberKey, normalizedName: draft.normalizedName } },
      select: NAMED_ITEM_SELECT,
    });
    return existing && !existing.isActive
      ? { ok: false, reason: "inactiveNameTaken", item: existing }
      : { ok: false, reason: "nameTaken" };
  }
}

/** Renames one of the member's payment methods. */
export async function renamePaymentMethod(
  memberKey: string,
  id: string,
  expectedVersion: number,
  draft: { name: string; normalizedName: string },
): Promise<NamedItemResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      const { count } = await tx.paymentMethod.updateMany({
        where: { id, memberKey, version: expectedVersion },
        data: { name: draft.name, normalizedName: draft.normalizedName, version: { increment: 1 } },
      });
      if (count === 0) return missingOrStale(tx, memberKey, id);
      const item = await tx.paymentMethod.findUniqueOrThrow({
        where: { id },
        select: NAMED_ITEM_SELECT,
      });
      await bumpRevision(tx);
      return { ok: true as const, item };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const existing = await prisma.paymentMethod.findUnique({
      where: { memberKey_normalizedName: { memberKey, normalizedName: draft.normalizedName } },
      select: { isActive: true },
    });
    return {
      ok: false,
      reason: existing && !existing.isActive ? "renameToInactiveName" : "nameTaken",
    };
  }
}

/**
 * Turns one of the member's payment methods off or back on (spec 7.2). The last active
 * one can't be turned off; all of the member's rows are locked first, in id order (see
 * setCategoryActive).
 */
export async function setPaymentMethodActive(
  memberKey: string,
  id: string,
  expectedVersion: number,
  active: boolean,
): Promise<NamedItemResult> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string; version: number; isActive: boolean }[]>`
      SELECT id, version, "isActive" FROM payment_method
      WHERE "memberKey" = ${memberKey} ORDER BY id FOR UPDATE`;
    const row = rows.find((candidate) => candidate.id === id);
    if (!row) return { ok: false as const, reason: "notFound" as const };
    if (row.version !== expectedVersion) return { ok: false as const, reason: "stale" as const };
    if (!active && row.isActive && rows.filter((other) => other.isActive).length === 1) {
      return { ok: false as const, reason: "lastActive" as const };
    }
    const item = await tx.paymentMethod.update({
      where: { id },
      data: { isActive: active, version: { increment: 1 } },
      select: NAMED_ITEM_SELECT,
    });
    await bumpRevision(tx);
    return { ok: true as const, item };
  });
}

async function missingOrStale(
  tx: Prisma.TransactionClient,
  memberKey: string,
  id: string,
): Promise<NamedItemFailure> {
  const exists = await tx.paymentMethod.count({ where: { id, memberKey } });
  return { ok: false, reason: exists ? "stale" : "notFound" };
}
