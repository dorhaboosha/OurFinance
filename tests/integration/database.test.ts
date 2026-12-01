import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  createBasics,
  createCategory,
  createMembers,
  createPaymentMethod,
  createTransaction,
  resetDatabase,
} from "./helpers";

beforeEach(resetDatabase);

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

describe("connection", () => {
  it("uses the test database, not the development one", async () => {
    const [row] = await prisma.$queryRaw<{ db: string }[]>`select current_database() as db`;
    expect(row.db).toBe("ourfinance_test");
  });

  it("stores times with their time zone, and transaction dates as plain dates", async () => {
    const rows = await prisma.$queryRaw<{ column: string; type: string }[]>`
      select column_name as column, data_type as type from information_schema.columns
      where table_name = 'transaction'
        and column_name in ('transactionDate', 'createdAt', 'deletedAt')
      order by column_name`;
    expect(rows).toEqual([
      { column: "createdAt", type: "timestamp with time zone" },
      { column: "deletedAt", type: "timestamp with time zone" },
      { column: "transactionDate", type: "date" },
    ]);
  });
});

describe("members", () => {
  it("have keys that work in env var names", async () => {
    await expect(prisma.member.create({ data: { key: "Dor" } })).rejects.toThrow(
      /member_key_check/,
    );
  });

  it("start with the default name (null) and notifications on", async () => {
    await createMembers();
    expect(await prisma.member.findUniqueOrThrow({ where: { key: "dor" } })).toMatchObject({
      displayName: null,
      notificationsEnabled: true,
    });
  });

  it("have a display name of 1–20 characters, or none", async () => {
    await createMembers();
    const rename = (displayName: string) =>
      prisma.member.update({ where: { key: "dor" }, data: { displayName } });
    await expect(rename("   ")).rejects.toThrow(/member_display_name_check/);
    await expect(rename("א".repeat(21))).rejects.toThrow(/member_display_name_check/);
    expect((await rename("א".repeat(20))).displayName).toHaveLength(20);
  });

  it("can't be deleted", async () => {
    await createMembers();
    await expect(prisma.member.delete({ where: { key: "dor" } })).rejects.toThrow(
      /can't be deleted/,
    );
    expect(await prisma.member.count()).toBe(2);
  });
});

describe("categories", () => {
  it("have unique normalized names within a type", async () => {
    await createCategory({ type: "EXPENSE", name: "שונות" });
    await expect(createCategory({ type: "EXPENSE", name: "שונות" })).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("can have the same name in income and expenses", async () => {
    await createCategory({ type: "EXPENSE", name: "שונות" });
    const income = await createCategory({ type: "INCOME", name: "שונות" });
    expect(income).toMatchObject({ isActive: true, version: 1 });
  });

  it("have a name of 1–40 characters", async () => {
    await expect(createCategory({ name: "  ", normalizedName: "x" })).rejects.toThrow(
      /category_name_check/,
    );
    await expect(createCategory({ name: "א".repeat(41) })).rejects.toThrow(/category_name_check/);
    expect((await createCategory({ name: "א".repeat(40) })).name).toHaveLength(40);
  });

  it("can't be deleted while a transaction uses them", async () => {
    const basics = await createBasics();
    await createTransaction(basics);
    await expect(prisma.category.delete({ where: { id: basics.expense.id } })).rejects.toThrow();
  });
});

describe("payment methods", () => {
  it("have unique normalized names per member", async () => {
    await createMembers();
    await createPaymentMethod("dor", "ויזה");
    await expect(createPaymentMethod("dor", "ויזה")).rejects.toMatchObject({ code: "P2002" });
    expect((await createPaymentMethod("maayan", "ויזה")).memberKey).toBe("maayan");
  });

  it("have a name of 1–40 characters", async () => {
    await createMembers();
    await expect(createPaymentMethod("dor", "א".repeat(41))).rejects.toThrow(
      /payment_method_name_check/,
    );
  });

  it("belong to a member", async () => {
    await expect(createPaymentMethod("nobody")).rejects.toMatchObject({ code: "P2003" });
  });
});

describe("transactions", () => {
  it("save a personal and a shared transaction, at version 1", async () => {
    const basics = await createBasics();
    const personal = await createTransaction(basics);
    expect(personal).toMatchObject({ version: 1, deletedAt: null, description: null });
    const shared = await createTransaction(basics, {
      scope: "SHARED",
      ownerKey: null,
      paidByKey: "maayan",
      paymentMethodId: basics.maayanCard.id,
    });
    expect(shared.paidByKey).toBe("maayan");
  });

  it("keep the date as it was entered", async () => {
    const basics = await createBasics();
    const saved = await createTransaction(basics, { transactionDate: new Date("2024-02-29") });
    expect(saved.transactionDate.toISOString().slice(0, 10)).toBe("2024-02-29");
  });

  it.each([0, -100, 100_000_001])("reject an amount of %i agorot", async (amountAgorot) => {
    const basics = await createBasics();
    await expect(createTransaction(basics, { amountAgorot })).rejects.toThrow(
      /transaction_amount_check/,
    );
  });

  it.each([1, 100_000_000])("accept an amount of %i agorot", async (amountAgorot) => {
    const basics = await createBasics();
    expect((await createTransaction(basics, { amountAgorot })).amountAgorot).toBe(amountAgorot);
  });

  it("reject a date before 2020", async () => {
    const basics = await createBasics();
    await expect(
      createTransaction(basics, { transactionDate: new Date("2019-12-31") }),
    ).rejects.toThrow(/transaction_date_check/);
    const first = await createTransaction(basics, { transactionDate: new Date("2020-01-01") });
    expect(first.transactionDate.toISOString().slice(0, 10)).toBe("2020-01-01");
  });

  it("reject a blank description or one longer than 200 characters", async () => {
    const basics = await createBasics();
    for (const description of ["", "   ", "א".repeat(201)]) {
      await expect(createTransaction(basics, { description })).rejects.toThrow(
        /transaction_description_check/,
      );
    }
    expect(
      (await createTransaction(basics, { description: "א".repeat(200) })).description,
    ).toHaveLength(200);
  });

  describe("ownership (spec 3.4)", () => {
    it("rejects a personal transaction with no owner", async () => {
      const basics = await createBasics();
      await expect(createTransaction(basics, { ownerKey: null })).rejects.toThrow(
        /transaction_owner_check/,
      );
    });

    it("rejects a personal transaction owned by someone other than who paid", async () => {
      const basics = await createBasics();
      await expect(createTransaction(basics, { ownerKey: "maayan" })).rejects.toThrow(
        /transaction_owner_check/,
      );
    });

    it("rejects a shared transaction with an owner", async () => {
      const basics = await createBasics();
      await expect(createTransaction(basics, { scope: "SHARED" })).rejects.toThrow(
        /transaction_owner_check/,
      );
    });

    it("rejects turning a personal transaction shared without clearing the owner", async () => {
      const basics = await createBasics();
      const transaction = await createTransaction(basics);
      await expect(
        prisma.transaction.update({ where: { id: transaction.id }, data: { scope: "SHARED" } }),
      ).rejects.toThrow(/transaction_owner_check/);
    });
  });

  it("reject a category of the other type", async () => {
    const basics = await createBasics();
    await expect(createTransaction(basics, { categoryId: basics.income.id })).rejects.toMatchObject(
      { code: "P2003" },
    );
    await expect(
      createTransaction(basics, { type: "INCOME", categoryId: basics.expense.id }),
    ).rejects.toMatchObject({ code: "P2003" });
  });

  it("reject changing the type without changing the category", async () => {
    const basics = await createBasics();
    const transaction = await createTransaction(basics);
    await expect(
      prisma.transaction.update({ where: { id: transaction.id }, data: { type: "INCOME" } }),
    ).rejects.toMatchObject({ code: "P2003" });
  });

  it("reject a payment method of someone other than who paid", async () => {
    const basics = await createBasics();
    await expect(
      createTransaction(basics, { paymentMethodId: basics.maayanCard.id }),
    ).rejects.toMatchObject({ code: "P2003" });
    await expect(
      createTransaction(basics, {
        scope: "SHARED",
        ownerKey: null,
        paidByKey: "maayan",
        paymentMethodId: basics.dorCard.id,
      }),
    ).rejects.toMatchObject({ code: "P2003" });
  });

  it("are deleted softly: both when and by whom", async () => {
    const basics = await createBasics();
    const transaction = await createTransaction(basics);
    const softDelete = (data: { deletedAt?: Date; deletedByKey?: string }) =>
      prisma.transaction.update({ where: { id: transaction.id }, data });
    await expect(softDelete({ deletedAt: new Date() })).rejects.toThrow(
      /transaction_deleted_check/,
    );
    await expect(softDelete({ deletedByKey: "dor" })).rejects.toThrow(/transaction_deleted_check/);
    expect(await softDelete({ deletedAt: new Date(), deletedByKey: "dor" })).toMatchObject({
      deletedByKey: "dor",
    });
  });

  it("can't be deleted for real", async () => {
    const basics = await createBasics();
    const transaction = await createTransaction(basics);
    await expect(prisma.transaction.delete({ where: { id: transaction.id } })).rejects.toThrow(
      /can't be deleted/,
    );
    await expect(prisma.transaction.deleteMany()).rejects.toThrow(/can't be deleted/);
    expect(await prisma.transaction.count()).toBe(1);
  });
});

describe("history", () => {
  async function sharedTransaction() {
    const basics = await createBasics();
    return createTransaction(basics, { scope: "SHARED", ownerKey: null });
  }

  it("records the changes of an edit, and the whole transaction otherwise", async () => {
    const transaction = await sharedTransaction();
    const event = (action: "CREATE" | "UPDATE", content: object) =>
      prisma.transactionAuditEvent.create({
        data: { transactionId: transaction.id, actorKey: "dor", action, ...content },
      });
    await expect(event("UPDATE", { snapshot: {} })).rejects.toThrow(
      /transaction_audit_event_content_check/,
    );
    await expect(event("CREATE", { changes: {} })).rejects.toThrow(
      /transaction_audit_event_content_check/,
    );
    await event("UPDATE", { changes: { amountAgorot: { from: 100, to: 200 } } });
    await event("CREATE", { snapshot: { amountAgorot: 100 } });
    expect(await prisma.transactionAuditEvent.count()).toBe(2);
  });

  it("can't be changed or deleted", async () => {
    const transaction = await sharedTransaction();
    const event = await prisma.transactionAuditEvent.create({
      data: { transactionId: transaction.id, actorKey: "dor", action: "CREATE", snapshot: {} },
    });
    await expect(
      prisma.transactionAuditEvent.update({
        where: { id: event.id },
        data: { actorKey: "maayan" },
      }),
    ).rejects.toThrow(/can't be updated/);
    await expect(prisma.transactionAuditEvent.delete({ where: { id: event.id } })).rejects.toThrow(
      /can't be deleted/,
    );
  });
});

describe("notifications", () => {
  async function notify(recipientKey: string, actorKey: string) {
    const basics = await createBasics();
    const transaction = await createTransaction(basics, { scope: "SHARED", ownerKey: null });
    return prisma.notification.create({
      data: {
        recipientKey,
        actorKey,
        transactionId: transaction.id,
        action: "CREATE",
        snapshot: {},
      },
    });
  }

  it("go to the other user, never to whoever made the change", async () => {
    await expect(notify("dor", "dor")).rejects.toThrow(/notification_recipient_check/);
  });

  it("can be marked read, but not deleted", async () => {
    const notification = await notify("maayan", "dor");
    const read = await prisma.notification.update({
      where: { id: notification.id },
      data: { readAt: new Date() },
    });
    expect(read.readAt).toBeInstanceOf(Date);
    await expect(prisma.notification.delete({ where: { id: notification.id } })).rejects.toThrow(
      /can't be deleted/,
    );
  });
});

describe("data_state", () => {
  it("holds a single row with id 1", async () => {
    await prisma.dataState.create({ data: {} });
    await expect(prisma.dataState.create({ data: { id: 2 } })).rejects.toThrow(
      /data_state_single_row_check/,
    );
  });
});
