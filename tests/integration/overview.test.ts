import { afterAll, beforeEach, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { getBreakdowns, getMonthSums } from "@/modules/overview/overview";
import { createBasics, createCategory, createTransaction, resetDatabase } from "./helpers";

// The overviews' sums (spec 9–11, 17), against the database.

let basics: Awaited<ReturnType<typeof createBasics>>;

beforeEach(async () => {
  await resetDatabase();
  basics = await createBasics();
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

type Overrides = Parameters<typeof createTransaction>[1];

/** Dor's, in November 2026 unless it says otherwise; `sum` in shekels. */
const dors = (sum: number, overrides?: Overrides) =>
  createTransaction(basics, { amountAgorot: sum * 100, ...overrides });
const maayans = (sum: number, overrides?: Overrides) =>
  dors(sum, {
    ownerKey: "maayan",
    paidByKey: "maayan",
    paymentMethodId: basics.maayanCard.id,
    createdByKey: "maayan",
    ...overrides,
  });
const shared = { scope: "SHARED", ownerKey: null } as const;
const income = () => ({ type: "INCOME", categoryId: basics.income.id }) as const;
const on = (date: string) => ({ transactionDate: new Date(date) });

it("a member's month: what they paid and received, personal and shared (spec 9.2)", async () => {
  const rent = await createCategory({ name: "שכר דירה" });
  await dors(12_000, income());
  await dors(1_000);
  await dors(2_000, { categoryId: rent.id });
  await dors(1_500, shared);
  await dors(500, { ...shared, categoryId: rent.id });
  // Not his month: paid by Maayan, deleted, or on the days around it.
  await maayans(70);
  await maayans(80, shared);
  await dors(90, { deletedAt: new Date(), deletedByKey: "dor" });
  await dors(100, on("2026-10-31"));
  await dors(100, on("2026-12-01"));

  const month = await getBreakdowns({ paidBy: "dor" }, "2026-11");
  expect(month.INCOME).toEqual({
    total: 1_200_000,
    shared: 0,
    categories: [{ id: basics.income.id, name: "משכורת", amountAgorot: 1_200_000 }],
  });
  expect(month.EXPENSE).toEqual({
    total: 500_000,
    shared: 200_000,
    // Equal sums, by name.
    categories: [
      { id: basics.expense.id, name: "סופר", amountAgorot: 250_000 },
      { id: rent.id, name: "שכר דירה", amountAgorot: 250_000 },
    ],
  });
});

it("a shared income counts for whoever received it (spec 11.2)", async () => {
  await maayans(300, { ...shared, ...income() });
  expect((await getBreakdowns({ paidBy: "maayan" }, "2026-11")).INCOME.total).toBe(30_000);
  expect((await getBreakdowns({ paidBy: "dor" }, "2026-11")).INCOME.total).toBe(0);
  expect((await getBreakdowns("shared", "2026-11")).INCOME.total).toBe(30_000);
});

it("the shared month: everything shared, whoever paid, and nothing personal", async () => {
  await dors(100, shared);
  await maayans(250, shared);
  await dors(1);
  await maayans(2);
  await maayans(3, { ...shared, deletedAt: new Date(), deletedByKey: "dor" });
  expect((await getBreakdowns("shared", "2026-11")).EXPENSE).toEqual({
    total: 35_000,
    shared: 35_000,
    categories: [{ id: basics.expense.id, name: "סופר", amountAgorot: 35_000 }],
  });
});

it("a month with nothing is zeros", async () => {
  const nothing = { total: 0, shared: 0, categories: [] };
  expect(await getBreakdowns({ paidBy: "dor" }, "2026-11")).toEqual({
    INCOME: nothing,
    EXPENSE: nothing,
  });
});

it("twelve months up to the current one, with their first and last days (spec 17.1)", async () => {
  await dors(1, on("2025-12-31"));
  await dors(2, on("2026-01-01"));
  await dors(3, on("2026-01-31"));
  await dors(4, { ...income(), ...on("2026-01-31") });
  await dors(5, { ...shared, ...on("2026-12-31") });
  await maayans(6, { ...shared, ...on("2026-12-31") });
  await maayans(7, on("2026-12-31"));

  const months = await getMonthSums({ paidBy: "dor" }, "2026-12");
  expect(months).toHaveLength(12);
  expect(months[0]).toEqual({ month: "2026-01", income: 400, expenses: 500 });
  expect(months[1]).toEqual({ month: "2026-02", income: 0, expenses: 0 });
  expect(months[11]).toEqual({ month: "2026-12", income: 0, expenses: 500 });
  expect((await getMonthSums("shared", "2026-12"))[11].expenses).toBe(1100);
});

it("adds up more than fits in a 32-bit integer", async () => {
  for (let i = 0; i < 25; i += 1) await dors(1_000_000);
  const sum = 2_500_000_000;
  expect((await getBreakdowns({ paidBy: "dor" }, "2026-11")).EXPENSE.total).toBe(sum);
  expect((await getMonthSums({ paidBy: "dor" }, "2026-11"))[11].expenses).toBe(sum);
});
