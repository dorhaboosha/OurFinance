import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { currentRevision } from "@/modules/data-state/revision";
import {
  createTransaction,
  deleteTransaction,
  getFormOptions,
  getHistory,
  getTransaction,
  updateTransaction,
} from "@/modules/transactions/transactions";
import type { TransactionData } from "@/modules/transactions/validation";
import { createBasics, createCategory, createPaymentMethod, resetDatabase } from "./helpers";

let basics: Awaited<ReturnType<typeof createBasics>>;

beforeEach(async () => {
  await resetDatabase();
  basics = await createBasics();
  await prisma.dataState.create({ data: { id: 1 } });
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

/** Dor's personal expense of 350 ₪, with changes. */
function data(changes: Partial<TransactionData> = {}): TransactionData {
  return {
    type: "EXPENSE",
    amountAgorot: 35_000,
    date: "2026-11-01",
    categoryId: basics.expense.id,
    scope: "PERSONAL",
    paidByKey: "dor",
    paymentMethodId: basics.dorCard.id,
    description: null,
    ...changes,
  };
}

const shared = (changes: Partial<TransactionData> = {}) => data({ scope: "SHARED", ...changes });

async function create(userKey: string, input: TransactionData) {
  const result = await createTransaction(userKey, input);
  if (!result.ok) throw new Error(`not created: ${JSON.stringify(result)}`);
  return result.id;
}

const events = (transactionId: string) =>
  prisma.transactionAuditEvent.findMany({
    where: { transactionId },
    orderBy: { occurredAt: "asc" },
    select: { action: true, actorKey: true, changes: true, snapshot: true },
  });

describe("creating", () => {
  it("a personal expense: the user's own, with no history", async () => {
    const before = await currentRevision();
    const id = await create("dor", data());
    expect(await prisma.transaction.findUnique({ where: { id } })).toMatchObject({
      ownerKey: "dor",
      paidByKey: "dor",
      createdByKey: "dor",
      version: 1,
    });
    expect(await getTransaction("dor", id)).toMatchObject({ date: "2026-11-01" });
    expect(await events(id)).toEqual([]);
    expect(await currentRevision()).toBe(before + 1);
  });

  it("a shared one that the other member paid, with its details in the history", async () => {
    const id = await create(
      "dor",
      shared({ paidByKey: "maayan", paymentMethodId: basics.maayanCard.id }),
    );
    expect(await prisma.transaction.findUnique({ where: { id } })).toMatchObject({
      ownerKey: null,
      paidByKey: "maayan",
      createdByKey: "dor",
    });
    expect(await events(id)).toMatchObject([
      {
        action: "CREATE",
        actorKey: "dor",
        snapshot: { amountAgorot: 35_000, category: { name: "סופר" }, paidByKey: "maayan" },
      },
    ]);
  });

  it("a personal one for the other member is impossible, whatever was sent", async () => {
    // Sent as Maayan's with her card: the owner is Dor, and the card isn't his.
    expect(
      await createTransaction(
        "dor",
        data({ paidByKey: "maayan", paymentMethodId: basics.maayanCard.id }),
      ),
    ).toEqual({
      ok: false,
      reason: "invalid",
      errors: { paymentMethodId: "paymentMethodUnavailable" },
    });
    expect(await prisma.transaction.count()).toBe(0);
  });

  it("refuses an inactive category or payment method, and a category of the other type", async () => {
    await createPaymentMethod("dor", "מזומן");
    await prisma.paymentMethod.update({
      where: { id: basics.dorCard.id },
      data: { isActive: false },
    });
    expect(await createTransaction("dor", data({ categoryId: basics.income.id }))).toEqual({
      ok: false,
      reason: "invalid",
      errors: {
        categoryId: "categoryUnavailable",
        paymentMethodId: "paymentMethodUnavailable",
      },
    });
  });
});

describe("visibility (spec 3.3)", () => {
  it("the partner's personal transactions can't be seen, edited or deleted", async () => {
    const id = await create("dor", data());
    expect(await getTransaction("maayan", id)).toBeNull();
    const hers = data({ paidByKey: "maayan", paymentMethodId: basics.maayanCard.id });
    const notFound = { ok: false, reason: "notFound" };
    expect(await updateTransaction("maayan", id, 1, hers)).toEqual(notFound);
    expect(await updateTransaction("maayan", id, 1, { ...hers, scope: "SHARED" })).toEqual(
      notFound,
    );
    expect(await deleteTransaction("maayan", id, 1)).toEqual(notFound);
    expect(await getTransaction("dor", id)).toMatchObject({ version: 1 });
    // Exactly what a made-up id gets.
    expect(await deleteTransaction("maayan", "missing", 1)).toEqual(notFound);
  });

  it("the history is for whoever may see the transaction", async () => {
    const id = await create("dor", shared());
    await updateTransaction("maayan", id, 1, shared({ amountAgorot: 500 }));
    for (const user of ["dor", "maayan"]) {
      expect(await getHistory(user, id)).toMatchObject([
        { action: "UPDATE", actorKey: "maayan", changes: { amountAgorot: { to: 500 } } },
        { action: "CREATE", actorKey: "dor", snapshot: { amountAgorot: 35_000 } },
      ]);
    }

    // Personal now: its owner's only. Shared again: both see all of it.
    await updateTransaction("dor", id, 2, data());
    expect(await getHistory("dor", id)).toHaveLength(3);
    expect(await getHistory("maayan", id)).toEqual([]);
    await updateTransaction("dor", id, 3, shared());
    expect(await getHistory("maayan", id)).toHaveLength(4);

    await deleteTransaction("dor", id, 4);
    expect(await getHistory("dor", id)).toEqual([]);
  });

  it("the form offers active items only, with both members' payment methods", async () => {
    const off = await createCategory({ name: "גז" });
    await prisma.category.update({ where: { id: off.id }, data: { isActive: false } });
    const options = await getFormOptions("dor");
    expect(options.categories.map((item) => item.name).sort()).toEqual(["משכורת", "סופר"]);
    expect(options.paymentMethods.map((item) => item.memberKey).sort()).toEqual(["dor", "maayan"]);
  });
});

describe("editing", () => {
  it("a shared one, by either member: records what changed", async () => {
    const id = await create("dor", shared());
    const before = await currentRevision();
    expect(await updateTransaction("maayan", id, 1, shared({ amountAgorot: 40_000 }))).toEqual({
      ok: true,
      id,
    });
    expect((await events(id))[1]).toEqual({
      action: "UPDATE",
      actorKey: "maayan",
      changes: { amountAgorot: { from: 35_000, to: 40_000 } },
      snapshot: null,
    });
    expect(await getTransaction("dor", id)).toMatchObject({ version: 2, createdByKey: "dor" });
    expect(await currentRevision()).toBe(before + 1);
  });

  it("from an old version is refused, and doesn't overwrite", async () => {
    const id = await create("dor", shared());
    await updateTransaction("maayan", id, 1, shared({ amountAgorot: 40_000 }));
    expect(await updateTransaction("dor", id, 1, shared({ amountAgorot: 1 }))).toEqual({
      ok: false,
      reason: "stale",
      version: 2,
    });
    expect(await deleteTransaction("dor", id, 1)).toEqual({
      ok: false,
      reason: "stale",
      version: 2,
    });
    expect(await getTransaction("dor", id)).toMatchObject({ amountAgorot: 40_000, version: 2 });
  });

  it("by both at once: one succeeds", async () => {
    const id = await create("dor", shared());
    const results = await Promise.all([
      updateTransaction("dor", id, 1, shared({ amountAgorot: 100 })),
      updateTransaction("maayan", id, 1, shared({ amountAgorot: 200 })),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([
      { ok: false, reason: "stale", version: 2 },
    ]);
    expect(await events(id)).toHaveLength(2);
  });

  it("with nothing changed writes nothing", async () => {
    const id = await create("dor", shared());
    const before = await currentRevision();
    expect(await updateTransaction("dor", id, 1, shared())).toEqual({ ok: true, id });
    expect(await getTransaction("dor", id)).toMatchObject({ version: 1 });
    expect(await events(id)).toHaveLength(1);
    expect(await currentRevision()).toBe(before);
  });

  it("can keep a category and payment method turned off since, but not choose them", async () => {
    const id = await create("dor", data());
    const other = await create(
      "dor",
      data({ categoryId: (await createCategory({ name: "גז" })).id }),
    );
    await prisma.category.update({ where: { id: basics.expense.id }, data: { isActive: false } });
    await prisma.paymentMethod.update({
      where: { id: basics.dorCard.id },
      data: { isActive: false },
    });
    expect(await updateTransaction("dor", id, 1, data({ amountAgorot: 1 }))).toMatchObject({
      ok: true,
    });
    expect(await updateTransaction("dor", other, 1, data())).toEqual({
      ok: false,
      reason: "invalid",
      errors: { categoryId: "categoryUnavailable" },
    });
  });
});

describe("shared and personal (spec 3.4)", () => {
  it("personal to shared starts the history, with the details as saved", async () => {
    const id = await create("dor", data());
    await updateTransaction("dor", id, 1, data({ amountAgorot: 500 }));
    expect(await updateTransaction("dor", id, 2, shared({ amountAgorot: 600 }))).toMatchObject({
      ok: true,
    });
    expect(await events(id)).toMatchObject([
      { action: "SHARE", actorKey: "dor", snapshot: { scope: "SHARED", amountAgorot: 600 } },
    ]);
    expect(await getTransaction("maayan", id)).not.toBeNull();
  });

  it("shared to personal makes it the one's who did it, with their own payment method", async () => {
    const id = await create("dor", shared());
    // Dor paid. Maayan makes it personal: it needs a payment method of hers.
    expect(await updateTransaction("maayan", id, 1, data())).toMatchObject({ reason: "invalid" });
    const hers = data({ paymentMethodId: basics.maayanCard.id, amountAgorot: 777 });
    expect(await updateTransaction("maayan", id, 1, hers)).toMatchObject({ ok: true });
    expect(await prisma.transaction.findUnique({ where: { id } })).toMatchObject({
      ownerKey: "maayan",
      paidByKey: "maayan",
      createdByKey: "dor",
    });
    // The event keeps it as it was while shared, not her new amount.
    expect((await events(id))[1]).toMatchObject({
      action: "UNSHARE",
      actorKey: "maayan",
      snapshot: { scope: "SHARED", paidByKey: "dor", amountAgorot: 35_000 },
    });

    // Dor, who still has it open, is told why it's gone; Maayan isn't affected.
    expect(await getTransaction("dor", id)).toBeNull();
    const noLongerShared = { ok: false, reason: "noLongerShared" };
    expect(await updateTransaction("dor", id, 1, shared())).toEqual(noLongerShared);
    expect(await deleteTransaction("dor", id, 1)).toEqual(noLongerShared);
    expect(await deleteTransaction("maayan", id, 2)).toMatchObject({ ok: true });
    expect(await deleteTransaction("maayan", id, 3)).toEqual({ ok: false, reason: "notFound" });
    // What she did with it since is hers alone: Dor gets the same answer as before.
    expect(await updateTransaction("dor", id, 1, shared())).toEqual(noLongerShared);
  });
});

describe("deleting (spec 13.3)", () => {
  it("a shared one keeps its details in the history, and shows nowhere", async () => {
    const id = await create("dor", shared());
    const before = await currentRevision();
    expect(await deleteTransaction("maayan", id, 1)).toEqual({ ok: true, id });
    expect(await getTransaction("dor", id)).toBeNull();
    expect((await events(id))[1]).toMatchObject({
      action: "DELETE",
      actorKey: "maayan",
      snapshot: { amountAgorot: 35_000 },
    });
    expect(await prisma.transaction.findUnique({ where: { id } })).toMatchObject({
      deletedByKey: "maayan",
    });
    expect(await currentRevision()).toBe(before + 1);
    expect(await updateTransaction("dor", id, 2, shared())).toEqual({
      ok: false,
      reason: "notFound",
    });
  });

  it("a personal one leaves no history", async () => {
    const id = await create("dor", data());
    expect(await deleteTransaction("dor", id, 1)).toMatchObject({ ok: true });
    expect(await events(id)).toEqual([]);
  });
});
