import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as notificationActions from "@/app/(app)/notification-actions";
import * as settingsActions from "@/app/(app)/settings/actions";
import * as transactionActions from "@/app/(app)/transactions/actions";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { seedDatabase } from "@/modules/seed/seed";
import { createPaymentMethod, createTransaction, createUser, resetDatabase } from "./helpers";

// Server actions are reachable by a direct POST, not only from the app's screens, so each
// one must check the session first (spec 23). Every exported action is called here by a
// caller who isn't signed in: each must send them to /login and change nothing. Then the
// payment-method actions are called by the other member: they change nothing either.

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
// Sends nothing in tests (Pusher is off), and after() works only inside a request.
vi.mock("@/modules/realtime/server", () => ({ notifyDataChanged: vi.fn() }));
// Messages are looked up inside a Next.js request only; their text doesn't matter here.
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));

vi.stubEnv("USER_EMAIL_DOR", "dor@example.com");
vi.stubEnv("USER_EMAIL_MAAYAN", "maayan@example.com");

beforeEach(async () => {
  await resetDatabase();
  await seedDatabase(prisma);
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

/** Everything the actions could change, to check that nothing did. */
async function snapshot() {
  return {
    members: await prisma.member.findMany({ orderBy: { key: "asc" } }),
    categories: await prisma.category.findMany({ orderBy: { id: "asc" } }),
    paymentMethods: await prisma.paymentMethod.findMany({ orderBy: { id: "asc" } }),
    transactions: await prisma.transaction.findMany({ orderBy: { id: "asc" } }),
    events: await prisma.transactionAuditEvent.count(),
    notifications: await prisma.notification.findMany({ orderBy: { id: "asc" } }),
    revision: (await prisma.dataState.findUniqueOrThrow({ where: { id: 1 } })).revision,
  };
}

describe("without a session", () => {
  it("every settings action sends the caller to /login and changes nothing", async () => {
    const category = await prisma.category.findFirstOrThrow();
    const method = await createPaymentMethod("dor", "ויזה");
    const before = await snapshot();

    const calls: Record<keyof typeof settingsActions, () => Promise<unknown>> = {
      updateDisplayNameAction: () => settingsActions.updateDisplayNameAction("פורץ"),
      setNotificationsAction: () => settingsActions.setNotificationsAction(false),
      createCategoryAction: () => settingsActions.createCategoryAction("EXPENSE", "פורץ"),
      renameCategoryAction: () =>
        settingsActions.renameCategoryAction(category.id, category.version, "פורץ"),
      setCategoryActiveAction: () =>
        settingsActions.setCategoryActiveAction(category.id, category.version, false),
      createPaymentMethodAction: () => settingsActions.createPaymentMethodAction("פורץ"),
      renamePaymentMethodAction: () =>
        settingsActions.renamePaymentMethodAction(method.id, method.version, "פורץ"),
      setPaymentMethodActiveAction: () =>
        settingsActions.setPaymentMethodActiveAction(method.id, method.version, false),
      finishWelcomeAction: () => settingsActions.finishWelcomeAction(),
    };
    for (const [name, call] of Object.entries(calls)) {
      await expect(call(), name).rejects.toThrow("REDIRECT:/login");
    }
    expect(await snapshot()).toEqual(before);
  });
});

/** Dor's transaction, and the form's input to save it, or a new one like it. */
async function dorsTransaction(scope: "PERSONAL" | "SHARED") {
  const expense = await prisma.category.findFirstOrThrow({ where: { type: "EXPENSE" } });
  const dorCard = await createPaymentMethod("dor", "ויזה");
  const transaction = await createTransaction(
    { expense, income: expense, dorCard, maayanCard: dorCard },
    scope === "SHARED" ? { scope, ownerKey: null } : {},
  );
  const input = {
    type: "EXPENSE",
    amount: "1",
    date: "2026-11-01",
    categoryId: expense.id,
    scope,
    paidByKey: "dor",
    paymentMethodId: dorCard.id,
    description: "",
  };
  return { transaction, input };
}

it("without a session, every transaction action sends the caller to /login and changes nothing", async () => {
  // Shared: anyone signed in could change it.
  const { transaction, input } = await dorsTransaction("SHARED");
  const before = await snapshot();
  const calls: Record<keyof typeof transactionActions, () => Promise<unknown>> = {
    createTransactionAction: () => transactionActions.createTransactionAction(input),
    updateTransactionAction: () =>
      transactionActions.updateTransactionAction(transaction.id, transaction.version, input),
    deleteTransactionAction: () =>
      transactionActions.deleteTransactionAction(transaction.id, transaction.version),
  };
  for (const [name, call] of Object.entries(calls)) {
    await expect(call(), name).rejects.toThrow("REDIRECT:/login");
  }
  expect(await snapshot()).toEqual(before);
});

it("without a session, every notification action sends the caller to /login and changes nothing", async () => {
  const { transaction } = await dorsTransaction("SHARED");
  const notification = await prisma.notification.create({
    data: {
      recipientKey: "maayan",
      actorKey: "dor",
      transactionId: transaction.id,
      action: "CREATE",
      snapshot: {},
    },
  });
  const before = await snapshot();
  const calls: Record<keyof typeof notificationActions, () => Promise<unknown>> = {
    markNotificationsReadAction: () =>
      notificationActions.markNotificationsReadAction([notification.id]),
  };
  for (const [name, call] of Object.entries(calls)) {
    await expect(call(), name).rejects.toThrow("REDIRECT:/login");
  }
  expect(await snapshot()).toEqual(before);
});

describe("signed in as Maayan", () => {
  beforeEach(async () => {
    const maayan = await createUser("maayan");
    vi.spyOn(auth.api, "getSession").mockResolvedValue({
      user: maayan,
      session: { id: "s", userId: maayan.id, token: "t", expiresAt: new Date() },
    } as never);
  });

  it("can't rename or turn off Dor's payment methods", async () => {
    // Two each, so that "the last active one can't be turned off" isn't what refuses it.
    const method = await createPaymentMethod("dor", "ויזה");
    await createPaymentMethod("dor", "מזומן");
    await createPaymentMethod("maayan", "ויזה");
    await createPaymentMethod("maayan", "מזומן");
    const before = await snapshot();
    expect(
      await settingsActions.renamePaymentMethodAction(method.id, method.version, "של מעיין"),
    ).toMatchObject({ ok: false });
    expect(
      await settingsActions.setPaymentMethodActiveAction(method.id, method.version, false),
    ).toMatchObject({ ok: false });
    expect(await snapshot()).toEqual(before);
  });

  it("can't change or delete Dor's personal transaction, but can a shared one", async () => {
    const personal = await dorsTransaction("PERSONAL");
    const before = await snapshot();
    const { id, version } = personal.transaction;
    const notFound = { ok: false, reason: "notFound" };
    expect(
      await transactionActions.updateTransactionAction(id, version, {
        ...personal.input,
        scope: "SHARED",
      }),
    ).toEqual(notFound);
    expect(await transactionActions.deleteTransactionAction(id, version)).toEqual(notFound);
    expect(await snapshot()).toEqual(before);

    await prisma.transaction.update({ where: { id }, data: { scope: "SHARED", ownerKey: null } });
    expect(await transactionActions.deleteTransactionAction(id, version)).toEqual({ ok: true, id });
  });

  it("marks read only her own notifications", async () => {
    const { transaction } = await dorsTransaction("SHARED");
    const notify = (recipientKey: string, actorKey: string) =>
      prisma.notification.create({
        data: {
          recipientKey,
          actorKey,
          transactionId: transaction.id,
          action: "CREATE",
          snapshot: {},
        },
      });
    const hers = await notify("maayan", "dor");
    const his = await notify("dor", "maayan");
    await notificationActions.markNotificationsReadAction([hers.id, his.id]);
    const readAt = async (id: string) =>
      (await prisma.notification.findUniqueOrThrow({ where: { id } })).readAt;
    expect(await readAt(hers.id)).not.toBeNull();
    expect(await readAt(his.id)).toBeNull();
  });

  it("adds a payment method to her own list only", async () => {
    const result = await settingsActions.createPaymentMethodAction("  מזומן  ");
    expect(result).toMatchObject({ ok: true, item: { name: "מזומן" } });
    expect(
      await prisma.paymentMethod.findMany({ select: { memberKey: true, name: true } }),
    ).toEqual([{ memberKey: "maayan", name: "מזומן" }]);
  });

  it("refuses invalid input before touching the database", async () => {
    const before = await snapshot();
    expect(await settingsActions.createCategoryAction("SAVINGS", "חיסכון")).toMatchObject({
      ok: false,
    });
    expect(await settingsActions.createCategoryAction("EXPENSE", "   ")).toMatchObject({
      ok: false,
      fieldError: "required",
    });
    expect(await settingsActions.updateDisplayNameAction("א".repeat(21))).toMatchObject({
      ok: false,
      fieldError: "tooLong",
    });
    expect(await settingsActions.setNotificationsAction("no")).toEqual({ ok: false });
    expect(await transactionActions.createTransactionAction({ amount: "1,200" })).toMatchObject({
      ok: false,
      reason: "invalid",
      errors: { amount: "amountFormat" },
    });
    expect(await transactionActions.deleteTransactionAction({ not: "x" }, 1)).toMatchObject({
      ok: false,
    });
    await notificationActions.markNotificationsReadAction("all");
    await notificationActions.markNotificationsReadAction([{ id: "x" }]);
    expect(await snapshot()).toEqual(before);
  });
});
