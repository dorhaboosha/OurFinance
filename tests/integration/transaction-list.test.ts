import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { LIST_PAGE_SIZE, getFilterOptions, listTransactions } from "@/modules/transactions/list";
import { LIST_SORTS, type ListQuery, parseListQuery } from "@/modules/transactions/list-query";
import { createBasics, createPaymentMethod, createTransaction, resetDatabase } from "./helpers";

// "All transactions" (spec 12), against the database.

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

const dors = (overrides?: Overrides) => createTransaction(basics, overrides);
const maayans = (overrides?: Overrides) =>
  dors({
    ownerKey: "maayan",
    paidByKey: "maayan",
    paymentMethodId: basics.maayanCard.id,
    createdByKey: "maayan",
    ...overrides,
  });
const shared = { scope: "SHARED", ownerKey: null } as const;

const list = (userKey: string, query: Partial<ListQuery> = {}) =>
  listTransactions(userKey, parseListQuery(query));

async function idsOf(userKey: string, query: Partial<ListQuery> = {}) {
  return (await list(userKey, query)).transactions.map((row) => row.id);
}

/** The searched-for transactions, whatever their order. */
async function found(query: Partial<ListQuery>) {
  return (await list("dor", query)).transactions.map((row) => row.description).sort();
}

describe("tabs and visibility (spec 3.3, 12.1)", () => {
  it("mine: what the member paid; shared: all the shared ones; never the partner's own", async () => {
    const mine = await dors({ transactionDate: new Date("2026-11-04") });
    const hers = await maayans({ transactionDate: new Date("2026-11-03") });
    const sharedMine = await dors({ ...shared, transactionDate: new Date("2026-11-02") });
    const sharedHers = await maayans({ ...shared, transactionDate: new Date("2026-11-01") });
    await dors({ ...shared, deletedAt: new Date(), deletedByKey: "dor" });

    expect(await idsOf("dor")).toEqual([mine.id, sharedMine.id]);
    expect(await idsOf("maayan")).toEqual([hers.id, sharedHers.id]);
    for (const user of ["dor", "maayan"]) {
      expect(await idsOf(user, { tab: "shared" })).toEqual([sharedMine.id, sharedHers.id]);
    }
  });

  it("no filter reaches the partner's personal transactions", async () => {
    await maayans({ description: "סוד" });
    const filters: Partial<ListQuery>[] = [
      { q: "סוד" },
      { method: basics.maayanCard.id },
      { category: basics.expense.id },
      { scope: "PERSONAL" },
      { type: "EXPENSE", from: "2026-11-01", to: "2026-11-01" },
    ];
    for (const filter of filters) {
      for (const tab of ["mine", "shared"] as const) {
        expect(await idsOf("dor", { ...filter, tab })).toEqual([]);
      }
    }
  });
});

describe("filters (spec 12.4)", () => {
  it("by dates, type, category, scope and payment method, together", async () => {
    const cash = await createPaymentMethod("dor", "מזומן");
    await dors({ description: "ישנה", transactionDate: new Date("2026-10-31") });
    await dors({ description: "אישית" });
    await dors({ ...shared, description: "משותפת" });
    await dors({ description: "מזומן", paymentMethodId: cash.id });
    await dors({ description: "משכורת", type: "INCOME", categoryId: basics.income.id });

    expect(await found({ to: "2026-10-31" })).toEqual(["ישנה"]);
    expect(await found({ from: "2026-11-01", to: "2026-11-30" })).toHaveLength(4);
    expect(await found({ type: "INCOME" })).toEqual(["משכורת"]);
    expect(await found({ category: basics.income.id })).toEqual(["משכורת"]);
    expect(await found({ scope: "SHARED" })).toEqual(["משותפת"]);
    expect(await found({ method: cash.id })).toEqual(["מזומן"]);
    expect(await found({ scope: "PERSONAL", type: "EXPENSE", from: "2026-11-01" })).toEqual([
      "אישית",
      "מזומן",
    ]);
  });

  it("searches the description as plain text, in any case", async () => {
    await dors({ description: "Coffee 50%" });
    await dors({ description: "a_b" });
    await dors({ description: "back\\slash" });
    await dors({ description: null });
    expect(await found({ q: "cOFFEE" })).toEqual(["Coffee 50%"]);
    expect(await found({ q: "%" })).toEqual(["Coffee 50%"]);
    expect(await found({ q: "_" })).toEqual(["a_b"]);
    expect(await found({ q: "\\" })).toEqual(["back\\slash"]);
    expect(await found({ q: "tea" })).toEqual([]);
  });

  it("offers inactive items too, but not the partner's unused ones", async () => {
    const off = { data: { isActive: false } };
    await prisma.category.update({ where: { id: basics.expense.id }, ...off });
    await prisma.paymentMethod.update({ where: { id: basics.dorCard.id }, ...off });
    const used = await createPaymentMethod("maayan", "בשימוש");
    const personal = await createPaymentMethod("maayan", "אישי");
    await maayans({ ...shared, paymentMethodId: used.id });
    await maayans({ paymentMethodId: personal.id });
    await prisma.paymentMethod.updateMany({ where: { memberKey: "maayan" }, ...off });

    const options = await getFilterOptions("dor");
    expect(options.categories).toHaveLength(2);
    expect(options.paymentMethods.map((item) => item.id).sort()).toEqual(
      [basics.dorCard.id, used.id].sort(),
    );
  });
});

describe("sorting and pages (spec 12.2, 12.5)", () => {
  /** 45 transactions with many equal dates and amounts, some created at the same moment. */
  async function createMany() {
    for (let index = 0; index < 45; index += 1) {
      await dors({
        amountAgorot: 100 * (1 + (index % 4)),
        transactionDate: new Date(`2026-11-0${1 + (index % 3)}`),
        createdAt: new Date(Date.UTC(2026, 10, 5, 0, 0, index % 5)),
      });
    }
  }

  it.each(LIST_SORTS)("%s: 20 more each time, each transaction once", async (sort) => {
    await createMany();
    let page = await list("dor", { sort });
    const lengths = [page.transactions.length];
    while (page.more) {
      const next = await list("dor", { sort, until: page.more });
      // What was shown stays as it was.
      expect(next.transactions.slice(0, page.transactions.length)).toEqual(page.transactions);
      page = next;
      lengths.push(page.transactions.length);
    }
    expect(lengths).toEqual([LIST_PAGE_SIZE, 2 * LIST_PAGE_SIZE, 45]);
    expect(new Set(page.transactions.map((row) => row.id)).size).toBe(45);

    const [by, direction] = sort.split("-");
    const values = page.transactions.map((row) =>
      by === "date" ? Number(row.date.replaceAll("-", "")) : row.amountAgorot,
    );
    const sorted = [...values].sort((a, b) => (direction === "asc" ? a - b : b - a));
    expect(values).toEqual(sorted);
  });

  it("new and deleted transactions don't shorten what's shown, or repeat or skip any", async () => {
    await createMany();
    const first = await list("dor");
    const last = first.transactions[LIST_PAGE_SIZE - 1];
    await dors({ transactionDate: new Date("2026-11-04") });
    await dors({ transactionDate: new Date("2026-11-04") });
    // The very one the next page continues after.
    await prisma.transaction.update({
      where: { id: last.id },
      data: { deletedAt: new Date(), deletedByKey: "dor" },
    });

    const next = await list("dor", { until: first.more! });
    const ids = next.transactions.map((row) => row.id);
    expect(ids).toHaveLength(LIST_PAGE_SIZE + 2 - 1 + LIST_PAGE_SIZE);
    for (const row of first.transactions) expect(ids.includes(row.id)).toBe(row.id !== last.id);
  });

  it("exactly a page has no more", async () => {
    for (let index = 0; index < LIST_PAGE_SIZE; index += 1) await dors();
    expect(await list("dor")).toMatchObject({ more: null });
  });
});
