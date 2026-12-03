import "server-only";
import type { Prisma, TransactionType } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isUniqueViolation } from "@/lib/prisma-errors";
import { bumpRevision } from "@/modules/data-state/revision";
import {
  NAMED_ITEM_SELECT,
  type NamedItem,
  type NamedItemFailure,
  type NamedItemResult,
} from "@/modules/named-items/types";

// Categories (spec 6): two lists, expenses and incomes, shared by both users, who can
// both manage them. Never deleted: turned off instead. Every change runs in a
// transaction that raises the revision last.

export type CategoryLists = Record<TransactionType, NamedItem[]>;

/** Both lists, each in creation order (spec 6.2), active and inactive. */
export async function listCategories(): Promise<CategoryLists> {
  const rows = await prisma.category.findMany({
    select: { ...NAMED_ITEM_SELECT, type: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  const lists: CategoryLists = { EXPENSE: [], INCOME: [] };
  for (const { type, ...item } of rows) lists[type].push(item);
  return lists;
}

/** Adds a category at the end of its list. */
export async function createCategory(
  type: TransactionType,
  draft: { name: string; normalizedName: string },
): Promise<NamedItemResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      const last = await tx.category.aggregate({ where: { type }, _max: { sortOrder: true } });
      const item = await tx.category.create({
        data: {
          type,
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
    const existing = await prisma.category.findUnique({
      where: { type_normalizedName: { type, normalizedName: draft.normalizedName } },
      select: NAMED_ITEM_SELECT,
    });
    return existing && !existing.isActive
      ? { ok: false, reason: "inactiveNameTaken", item: existing }
      : { ok: false, reason: "nameTaken" };
  }
}

/** Renames a category: the new name shows everywhere, old transactions too (spec 6.2). */
export async function renameCategory(
  id: string,
  expectedVersion: number,
  draft: { name: string; normalizedName: string },
): Promise<NamedItemResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      const { count } = await tx.category.updateMany({
        where: { id, version: expectedVersion },
        data: { name: draft.name, normalizedName: draft.normalizedName, version: { increment: 1 } },
      });
      if (count === 0) return missingOrStale(tx, id);
      const item = await tx.category.findUniqueOrThrow({
        where: { id },
        select: NAMED_ITEM_SELECT,
      });
      await bumpRevision(tx);
      return { ok: true as const, item };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const { type } = await prisma.category.findUniqueOrThrow({
      where: { id },
      select: { type: true },
    });
    const existing = await prisma.category.findUnique({
      where: { type_normalizedName: { type, normalizedName: draft.normalizedName } },
      select: { isActive: true },
    });
    return {
      ok: false,
      reason: existing && !existing.isActive ? "renameToInactiveName" : "nameTaken",
    };
  }
}

/**
 * Turns a category off or back on (spec 6.2). Transactions keep it either way. The last
 * active category of a type can't be turned off: every category of that type is locked
 * first, in id order, so two people turning off the last two at once can't both succeed
 * and no two such transactions can deadlock.
 */
export async function setCategoryActive(
  id: string,
  expectedVersion: number,
  active: boolean,
): Promise<NamedItemResult> {
  const target = await prisma.category.findUnique({ where: { id }, select: { type: true } });
  if (!target) return { ok: false, reason: "notFound" };

  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string; version: number; isActive: boolean }[]>`
      SELECT id, version, "isActive" FROM category
      WHERE type = ${target.type}::"TransactionType" ORDER BY id FOR UPDATE`;
    const row = rows.find((candidate) => candidate.id === id);
    if (!row) return { ok: false as const, reason: "notFound" as const };
    if (row.version !== expectedVersion) return { ok: false as const, reason: "stale" as const };
    if (!active && row.isActive && rows.filter((other) => other.isActive).length === 1) {
      return { ok: false as const, reason: "lastActive" as const };
    }
    const item = await tx.category.update({
      where: { id },
      data: { isActive: active, version: { increment: 1 } },
      select: NAMED_ITEM_SELECT,
    });
    await bumpRevision(tx);
    return { ok: true as const, item };
  });
}

async function missingOrStale(tx: Prisma.TransactionClient, id: string): Promise<NamedItemFailure> {
  const exists = await tx.category.count({ where: { id } });
  return { ok: false, reason: exists ? "stale" : "notFound" };
}
