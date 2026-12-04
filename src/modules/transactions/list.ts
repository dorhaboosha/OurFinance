import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { dateToDb } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { listMembers } from "@/modules/members/members";
import { type ListQuery, parsePosition, positionOf } from "./list-query";
import { VIEW_SELECT, toView } from "./transactions";
import type { FormOptions, TransactionView } from "./types";
import { visibleTo } from "./visibility";

// "All transactions" (spec 12): filtered, sorted and paged by the database.

export const LIST_PAGE_SIZE = 20;

export type TransactionList = {
  transactions: TransactionView[];
  /** The query's `until` that also shows the next ones, or null: there are no more. */
  more: string | null;
};

/**
 * The transactions a query shows: everything down to where it had already reached
 * (`until`), and a page more. From the top each time, so a refresh never shortens the
 * list, shows old details or repeats a transaction that moved.
 */
export async function listTransactions(
  userKey: string,
  query: ListQuery,
): Promise<TransactionList> {
  const where: Prisma.TransactionWhereInput = {
    AND: [visibleTo(userKey), matching(userKey, query)],
  };
  const order = orderOf(query.sort);
  const until = parsePosition(query.until);
  const shown = until
    ? await prisma.transaction.count({ where: { AND: [where], NOT: after(until, order) } })
    : 0;

  const size = shown + LIST_PAGE_SIZE;
  const rows = await prisma.transaction.findMany({
    where,
    select: VIEW_SELECT,
    orderBy: order.map(([field, direction]) => ({ [field]: direction })),
    // One more than shown, to know whether there are more.
    take: size + 1,
  });
  const transactions = rows.slice(0, size).map(toView);
  return {
    transactions,
    more: rows.length > size ? positionOf(transactions[size - 1]) : null,
  };
}

function matching(userKey: string, query: ListQuery): Prisma.TransactionWhereInput {
  const { type, scope, category, method, from, to, q } = query;
  return {
    // "Mine" is whatever the member paid or received, shared or not (spec 12.1).
    ...(query.tab === "mine" ? { paidByKey: userKey } : { scope: "SHARED" }),
    ...(scope && { scope }),
    ...(type && { type }),
    ...(category && { categoryId: category }),
    ...(method && { paymentMethodId: method }),
    transactionDate: { gte: from ? dateToDb(from) : undefined, lte: to ? dateToDb(to) : undefined },
    // Prisma leaves LIKE's wildcards as they are, and they're text here.
    ...(q && {
      description: { contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" },
    }),
  };
}

type Order = ["transactionDate" | "amountAgorot" | "createdAt" | "id", "asc" | "desc"][];

/** Always down to the id, so the order is the same every time (spec 12.2). */
function orderOf(sort: ListQuery["sort"]): Order {
  const [by, direction] = sort.split("-") as ["date" | "amount", "asc" | "desc"];
  return by === "date"
    ? [
        ["transactionDate", direction],
        ["createdAt", direction],
        ["id", direction],
      ]
    : [
        ["amountAgorot", direction],
        ["transactionDate", "desc"],
        ["createdAt", "desc"],
        ["id", "desc"],
      ];
}

/** The transactions after a position: at the first field that differs, further on. */
function after(position: NonNullable<ReturnType<typeof parsePosition>>, order: Order) {
  const values = { ...position, transactionDate: dateToDb(position.date) };
  return {
    OR: order.map(([field, direction], index) => ({
      ...Object.fromEntries(order.slice(0, index).map(([before]) => [before, values[before]])),
      [field]: { [direction === "asc" ? "gt" : "lt"]: values[field] },
    })),
  } satisfies Prisma.TransactionWhereInput;
}

/**
 * What the filters offer (spec 12.4): every category and the member's own payment
 * methods, also inactive ones; and the partner's that are active or that a shared
 * transaction shows anyway (spec 7.2).
 */
export async function getFilterOptions(userKey: string): Promise<FormOptions> {
  const orderBy = [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }];
  const [members, categories, paymentMethods] = await Promise.all([
    listMembers(),
    prisma.category.findMany({
      select: { id: true, name: true, type: true, isActive: true },
      orderBy,
    }),
    prisma.paymentMethod.findMany({
      where: {
        OR: [
          { memberKey: userKey },
          { isActive: true },
          { transactions: { some: { scope: "SHARED", deletedAt: null } } },
        ],
      },
      select: { id: true, name: true, memberKey: true, isActive: true },
      orderBy,
    }),
  ]);
  return { userKey, members, categories, paymentMethods };
}
