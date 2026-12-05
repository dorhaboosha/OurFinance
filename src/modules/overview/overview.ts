import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { type Month, datesOf, monthsUntil } from "@/lib/months";
import { prisma } from "@/lib/prisma";
import type { TransactionScope, TransactionType } from "@/modules/transactions/types";

// The sums in the overviews (spec 9–11, 17), added up by the database. Both members may
// see both members' sums, but only by category and month (spec 3.3): nothing here returns
// a single transaction.

/**
 * Whose sums: what a member paid and received, personal or shared; or everything shared,
 * whoever paid (spec 17.3).
 */
export type Whose = { paidBy: string } | "shared";

export type CategorySum = { id: string; name: string; amountAgorot: number };
export type Breakdown = {
  total: number;
  /** The part of the total that is shared. */
  shared: number;
  /** The largest first. */
  categories: CategorySum[];
};
export type MonthSums = { month: Month; income: number; expenses: number };

/** The months in the charts, the current one included (spec 17.1). */
export const CHART_MONTHS = 12;

function matching(whose: Whose): Prisma.Sql {
  return whose === "shared"
    ? Prisma.sql`t."deletedAt" IS NULL AND t.scope = 'SHARED'`
    : Prisma.sql`t."deletedAt" IS NULL AND t."paidByKey" = ${whose.paidBy}`;
}

/** A month's incomes and expenses, by category. */
export async function getBreakdowns(
  whose: Whose,
  month: Month,
): Promise<Record<TransactionType, Breakdown>> {
  const { from, to } = datesOf(month);
  // Sums are cast to float8, which is exact here and comes back as a number.
  const rows = await prisma.$queryRaw<
    (CategorySum & { type: TransactionType; scope: TransactionScope })[]
  >`
    SELECT c.id, c.name, t.type, t.scope, sum(t."amountAgorot")::float8 AS "amountAgorot"
    FROM "transaction" t JOIN category c ON c.id = t."categoryId"
    WHERE ${matching(whose)} AND t."transactionDate" BETWEEN ${from}::date AND ${to}::date
    GROUP BY c.id, t.type, t.scope`;

  const breakdownOf = (type: TransactionType): Breakdown => {
    const breakdown: Breakdown = { total: 0, shared: 0, categories: [] };
    for (const { id, name, amountAgorot, scope } of rows.filter((row) => row.type === type)) {
      breakdown.total += amountAgorot;
      if (scope === "SHARED") breakdown.shared += amountAgorot;
      const category = breakdown.categories.find((item) => item.id === id);
      if (category) category.amountAgorot += amountAgorot;
      else breakdown.categories.push({ id, name, amountAgorot });
    }
    breakdown.categories.sort(
      (a, b) => b.amountAgorot - a.amountAgorot || a.name.localeCompare(b.name),
    );
    return breakdown;
  };
  return { INCOME: breakdownOf("INCOME"), EXPENSE: breakdownOf("EXPENSE") };
}

/** The incomes and expenses of each of the last months, the oldest first (spec 17.1). */
export async function getMonthSums(whose: Whose, current: Month): Promise<MonthSums[]> {
  const months = monthsUntil(current, CHART_MONTHS);
  const rows = await prisma.$queryRaw<{ month: Month; type: TransactionType; sum: number }[]>`
    SELECT to_char(t."transactionDate", 'YYYY-MM') AS month, t.type,
      sum(t."amountAgorot")::float8 AS sum
    FROM "transaction" t
    WHERE ${matching(whose)} AND t."transactionDate" >= ${datesOf(months[0]).from}::date
    GROUP BY 1, 2`;
  const sumOf = (month: Month, type: TransactionType) =>
    rows.find((row) => row.month === month && row.type === type)?.sum ?? 0;
  return months.map((month) => ({
    month,
    income: sumOf(month, "INCOME"),
    expenses: sumOf(month, "EXPENSE"),
  }));
}
