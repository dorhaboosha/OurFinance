import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { countUnread, listNotifications, markRead } from "@/modules/notifications/notifications";
import {
  createTransaction,
  deleteTransaction,
  updateTransaction,
} from "@/modules/transactions/transactions";
import type { TransactionData } from "@/modules/transactions/validation";
import { createBasics, resetDatabase } from "./helpers";

// Notifications (spec 14): made with the change, for the other member only, and listed
// for the bell with what can still be opened.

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

/** A shared expense of 350 ₪ that Dor paid, with changes. */
function shared(changes: Partial<TransactionData> = {}): TransactionData {
  return {
    type: "EXPENSE",
    amountAgorot: 35_000,
    date: "2026-11-01",
    categoryId: basics.expense.id,
    scope: "SHARED",
    paidByKey: "dor",
    paymentMethodId: basics.dorCard.id,
    description: null,
    ...changes,
  };
}

const personal = (changes: Partial<TransactionData> = {}) =>
  shared({ scope: "PERSONAL", ...changes });

async function create(userKey: string, input: TransactionData) {
  const result = await createTransaction(userKey, input);
  if (!result.ok) throw new Error(`not created: ${JSON.stringify(result)}`);
  return result.id;
}

const notifications = () =>
  prisma.notification.findMany({
    orderBy: { createdAt: "asc" },
    select: { recipientKey: true, actorKey: true, action: true, snapshot: true },
  });

describe("made with the change (spec 14.1)", () => {
  it("each change to a shared transaction tells the other member, with what it was", async () => {
    const id = await create("dor", shared());
    await updateTransaction("maayan", id, 1, shared({ amountAgorot: 30_000 }));
    await deleteTransaction("dor", id, 2);

    const transaction = {
      type: "EXPENSE",
      date: "2026-11-01",
      category: { id: basics.expense.id, name: "סופר" },
      scope: "SHARED",
      paidByKey: "dor",
      paymentMethod: { id: basics.dorCard.id, name: "כרטיס אשראי" },
      description: null,
    };
    expect(await notifications()).toEqual([
      {
        recipientKey: "maayan",
        actorKey: "dor",
        action: "CREATE",
        snapshot: { transaction: { ...transaction, amountAgorot: 35_000 }, changes: null },
      },
      {
        recipientKey: "dor",
        actorKey: "maayan",
        action: "UPDATE",
        // The transaction after the edit, and what changed.
        snapshot: {
          transaction: { ...transaction, amountAgorot: 30_000 },
          changes: { amountAgorot: { from: 35_000, to: 30_000 } },
        },
      },
      {
        recipientKey: "maayan",
        actorKey: "dor",
        action: "DELETE",
        snapshot: { transaction: { ...transaction, amountAgorot: 30_000 }, changes: null },
      },
    ]);
  });

  it("none for a personal transaction, or a save that changed nothing", async () => {
    const id = await create("dor", personal());
    await updateTransaction("dor", id, 1, personal({ amountAgorot: 1 }));
    await deleteTransaction("dor", id, 2);
    const sharedId = await create("dor", shared());
    await updateTransaction("maayan", sharedId, 1, shared());
    expect(await notifications()).toMatchObject([{ action: "CREATE" }]);
  });

  it("made shared tells as a new one; made personal, as it was while shared", async () => {
    const id = await create("dor", personal({ amountAgorot: 100 }));
    await updateTransaction("dor", id, 1, shared({ amountAgorot: 200 }));
    await updateTransaction("dor", id, 2, personal({ amountAgorot: 300 }));
    expect(await notifications()).toMatchObject([
      { recipientKey: "maayan", action: "SHARE", snapshot: { transaction: { amountAgorot: 200 } } },
      {
        recipientKey: "maayan",
        action: "UNSHARE",
        snapshot: { transaction: { amountAgorot: 200, scope: "SHARED" } },
      },
    ]);
  });

  it("none for a member who turned them off, and none later when they turn them back on", async () => {
    await prisma.member.update({ where: { key: "maayan" }, data: { notificationsEnabled: false } });
    const id = await create("dor", shared());
    await prisma.member.update({ where: { key: "maayan" }, data: { notificationsEnabled: true } });
    expect(await notifications()).toEqual([]);
    // The history is kept as always.
    expect(await prisma.transactionAuditEvent.count({ where: { transactionId: id } })).toBe(1);

    // Dor's own setting doesn't matter for what Maayan gets.
    await prisma.member.update({ where: { key: "dor" }, data: { notificationsEnabled: false } });
    await create("dor", shared());
    expect(await notifications()).toMatchObject([{ recipientKey: "maayan" }]);
  });

  it("the database refuses one for the member who made the change", async () => {
    const id = await create("dor", shared());
    await expect(
      prisma.notification.create({
        data: {
          recipientKey: "dor",
          actorKey: "dor",
          transactionId: id,
          action: "CREATE",
          snapshot: {},
        },
      }),
    ).rejects.toThrow();
  });
});

describe("the bell (spec 14.3)", () => {
  it("lists the member's own, newest first, and counts the unread", async () => {
    const first = await create("dor", shared());
    const second = await create("dor", shared({ amountAgorot: 100 }));
    await create("maayan", shared());

    const { items, names } = await listNotifications("maayan");
    expect(items.map((item) => [item.transactionId, item.unread, item.status])).toEqual([
      [second, true, "open"],
      [first, true, "open"],
    ]);
    expect(names).toEqual({ dor: "דור", maayan: "מעיין" });
    expect(await countUnread("maayan")).toBe(2);
    expect(await countUnread("dor")).toBe(1);
  });

  it("marks read only the ones given, and only the member's own", async () => {
    await create("dor", shared());
    await create("maayan", shared());
    const [maayans] = (await listNotifications("maayan")).items;
    const [dors] = (await listNotifications("dor")).items;

    await markRead("maayan", [maayans.id, dors.id]);
    expect(await countUnread("maayan")).toBe(0);
    expect(await countUnread("dor")).toBe(1);

    // One that came in after the bell showed the others stays new.
    await create("dor", shared({ amountAgorot: 100 }));
    await markRead("maayan", [maayans.id]);
    expect(await countUnread("maayan")).toBe(1);
    expect((await listNotifications("maayan")).items.map((item) => item.unread)).toEqual([
      true,
      false,
    ]);
  });

  it("shows the last 30 days only, and counts only those", async () => {
    await create("dor", shared());
    await create("dor", shared());
    const [older] = await prisma.notification.findMany({ select: { id: true } });
    await prisma.notification.update({
      where: { id: older.id },
      data: { createdAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) },
    });
    expect((await listNotifications("maayan")).items).toHaveLength(1);
    expect(await countUnread("maayan")).toBe(1);
  });

  it("says which transactions are gone, and why", async () => {
    const deleted = await create("dor", shared());
    await deleteTransaction("dor", deleted, 1);
    const unshared = await create("dor", shared());
    await updateTransaction("dor", unshared, 1, personal());
    // Made personal, then deleted by its owner: still just "no longer shared".
    const unsharedThenDeleted = await create("dor", shared());
    await updateTransaction("dor", unsharedThenDeleted, 1, personal());
    await deleteTransaction("dor", unsharedThenDeleted, 2);
    // Made personal by Maayan, who didn't pay it: hers now, so she can still open it.
    const hers = await create("dor", shared());
    await updateTransaction(
      "maayan",
      hers,
      1,
      personal({ paymentMethodId: basics.maayanCard.id, paidByKey: "maayan" }),
    );

    const status = (userKey: string) =>
      listNotifications(userKey).then(
        ({ items }) => new Map(items.map((item) => [item.transactionId, item.status])),
      );
    const maayans = await status("maayan");
    expect(maayans.get(deleted)).toBe("deleted");
    expect(maayans.get(unshared)).toBe("noLongerShared");
    expect(maayans.get(unsharedThenDeleted)).toBe("noLongerShared");
    expect(maayans.get(hers)).toBe("open");
    // Dor was told she made it personal: it's hers, and not his to open.
    expect((await status("dor")).get(hers)).toBe("noLongerShared");
  });
});
