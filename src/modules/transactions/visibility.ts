import type { Prisma } from "@/generated/prisma/client";

/**
 * The transactions a member may see one by one (spec 3.3): every shared one and their own
 * personal ones, not deleted. Every query that returns single transactions goes through
 * this; the partner's personal ones are only ever part of sums. Whoever may see a
 * transaction may also edit and delete it.
 */
export function visibleTo(userKey: string): Prisma.TransactionWhereInput {
  return { deletedAt: null, OR: [{ scope: "SHARED" }, { ownerKey: userKey }] };
}
