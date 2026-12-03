import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

/** The revision of all the shared data right now (spec 15.1). */
export async function currentRevision(): Promise<number> {
  const state = await prisma.dataState.findUnique({ where: { id: 1 }, select: { revision: true } });
  return state?.revision ?? 0;
}

/**
 * Raises the revision. Every saved change that another screen shows calls it inside the
 * change's transaction, as its last write (spec 15.1: the lock on data_state is taken
 * last, so every transaction locks in the same order). Returns the new revision.
 */
export async function bumpRevision(tx: Prisma.TransactionClient): Promise<number> {
  const state = await tx.dataState.upsert({
    where: { id: 1 },
    create: { id: 1, revision: 1 },
    update: { revision: { increment: 1 } },
    select: { revision: true },
  });
  return state.revision;
}
