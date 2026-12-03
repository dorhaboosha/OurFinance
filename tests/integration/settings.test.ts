import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  createCategory,
  listCategories,
  renameCategory,
  setCategoryActive,
} from "@/modules/categories/categories";
import { currentRevision } from "@/modules/data-state/revision";
import {
  getMemberSettings,
  getPartner,
  listMembers,
  markWelcomed,
  needsWelcome,
  setNotificationsEnabled,
  updateDisplayName,
} from "@/modules/members/members";
import {
  createPaymentMethod,
  listPaymentMethods,
  renamePaymentMethod,
  setPaymentMethodActive,
} from "@/modules/payment-methods/payment-methods";
import { seedDatabase } from "@/modules/seed/seed";
import { resetDatabase } from "./helpers";

beforeEach(async () => {
  await resetDatabase();
  await seedDatabase(prisma);
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

const draft = (name: string) => ({ name, normalizedName: name.toLowerCase() });

describe("members", () => {
  it("show the default names until one is saved", async () => {
    expect(await listMembers()).toEqual([
      { key: "dor", displayName: "דור" },
      { key: "maayan", displayName: "מעיין" },
    ]);
    expect(await getPartner("dor")).toEqual({ key: "maayan", displayName: "מעיין" });
  });

  it("save a new display name, shown everywhere, and raise the revision", async () => {
    const before = await currentRevision();
    expect(await updateDisplayName("dor", "דורי")).toEqual({ ok: true });
    expect(await getPartner("maayan")).toEqual({ key: "dor", displayName: "דורי" });
    expect(await currentRevision()).toBe(before + 1);
  });

  it("refuse the partner's current name, after normalizing (spec 3.5)", async () => {
    expect(await updateDisplayName("dor", "מעיין")).toEqual({ ok: false, reason: "nameTaken" });
    await updateDisplayName("maayan", "Maayan");
    expect(await updateDisplayName("dor", "maayan")).toEqual({ ok: false, reason: "nameTaken" });
    // Her old default is free again.
    expect(await updateDisplayName("dor", "מעיין")).toEqual({ ok: true });
  });

  it("save the default name as null, so it keeps following the config", async () => {
    await updateDisplayName("dor", "דורי");
    await updateDisplayName("dor", "דור");
    expect((await prisma.member.findUniqueOrThrow({ where: { key: "dor" } })).displayName).toBe(
      null,
    );
  });

  it("turn notifications on and off, each member separately (spec 14.5)", async () => {
    await setNotificationsEnabled("dor", false);
    expect((await getMemberSettings("dor")).notificationsEnabled).toBe(false);
    expect((await getMemberSettings("maayan")).notificationsEnabled).toBe(true);
  });

  it("need the first-login screen until they go past it or have payment methods (spec 7.1)", async () => {
    expect(await needsWelcome("dor")).toBe(true);
    await markWelcomed("dor");
    expect(await needsWelcome("dor")).toBe(false);
    expect(await needsWelcome("maayan")).toBe(true);
    await createPaymentMethod("maayan", draft("מזומן"));
    expect(await needsWelcome("maayan")).toBe(false);
  });
});

describe("categories", () => {
  it("are added at the end of their own list, and raise the revision", async () => {
    const before = await currentRevision();
    const result = await createCategory("INCOME", draft("מלגה"));
    expect(result).toMatchObject({ ok: true, item: { name: "מלגה", isActive: true, version: 1 } });
    const lists = await listCategories();
    expect(lists.INCOME.at(-1)?.name).toBe("מלגה");
    expect(lists.EXPENSE.map((item) => item.name)).not.toContain("מלגה");
    expect(await currentRevision()).toBe(before + 1);
  });

  it("refuse a name already in the same list, and allow it in the other", async () => {
    expect(await createCategory("EXPENSE", draft("שונות"))).toEqual({
      ok: false,
      reason: "nameTaken",
    });
    expect(await createCategory("INCOME", draft("חשמל"))).toMatchObject({ ok: true });
  });

  it("offer to turn back on an inactive category with the same name (spec 6.2)", async () => {
    const gas = (await listCategories()).EXPENSE.find((item) => item.name === "גז")!;
    const off = await setCategoryActive(gas.id, gas.version, false);
    expect(off).toMatchObject({ ok: true, item: { isActive: false, version: 2 } });
    expect(await createCategory("EXPENSE", draft("גז"))).toEqual({
      ok: false,
      reason: "inactiveNameTaken",
      item: { id: gas.id, name: "גז", isActive: false, version: 2 },
    });
    expect(await setCategoryActive(gas.id, 2, true)).toMatchObject({
      ok: true,
      item: { isActive: true, version: 3 },
    });
  });

  it("rename with optimistic locking", async () => {
    const water = (await listCategories()).EXPENSE.find((item) => item.name === "מים")!;
    expect(await renameCategory(water.id, water.version, draft("מים וביוב"))).toMatchObject({
      ok: true,
      item: { name: "מים וביוב", version: 2 },
    });
    // A second save from a form that loaded version 1 is refused.
    expect(await renameCategory(water.id, 1, draft("מים"))).toEqual({ ok: false, reason: "stale" });
    expect(await renameCategory("missing", 1, draft("מים"))).toEqual({
      ok: false,
      reason: "notFound",
    });
    // A rename to a name in use is refused too.
    expect(await renameCategory(water.id, 2, draft("חשמל"))).toEqual({
      ok: false,
      reason: "nameTaken",
    });
  });

  it("refuse a rename to an inactive one's name, saying so", async () => {
    const expenses = (await listCategories()).EXPENSE;
    const gas = expenses.find((item) => item.name === "גז")!;
    const water = expenses.find((item) => item.name === "מים")!;
    await setCategoryActive(gas.id, gas.version, false);
    expect(await renameCategory(water.id, water.version, draft("גז"))).toEqual({
      ok: false,
      reason: "renameToInactiveName",
    });
  });

  it("can't turn off the last active one of a type (spec 6.2)", async () => {
    const incomes = (await listCategories()).INCOME;
    for (const item of incomes.slice(1)) await setCategoryActive(item.id, item.version, false);
    const last = incomes[0];
    expect(await setCategoryActive(last.id, last.version, false)).toEqual({
      ok: false,
      reason: "lastActive",
    });
    // Expenses are a separate list.
    const rent = (await listCategories()).EXPENSE[0];
    expect(await setCategoryActive(rent.id, rent.version, false)).toMatchObject({ ok: true });
  });

  it("can't lose their last active one to two people turning off the last two at once", async () => {
    const incomes = (await listCategories()).INCOME;
    for (const item of incomes.slice(2)) await setCategoryActive(item.id, item.version, false);
    const [a, b] = incomes;
    const results = await Promise.all([
      setCategoryActive(a.id, a.version, false),
      setCategoryActive(b.id, b.version, false),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, reason: "lastActive" }]);
    expect((await listCategories()).INCOME.filter((item) => item.isActive)).toHaveLength(1);
  });

  it("refuse a stale version when turning off", async () => {
    const bus = (await listCategories()).EXPENSE.find((item) => item.name === "אוטובוס")!;
    await renameCategory(bus.id, bus.version, draft("תחבורה"));
    expect(await setCategoryActive(bus.id, bus.version, false)).toEqual({
      ok: false,
      reason: "stale",
    });
  });
});

describe("payment methods", () => {
  it("belong to one member, each with their own list and names", async () => {
    const dor = await createPaymentMethod("dor", draft("ויזה"));
    expect(dor).toMatchObject({ ok: true });
    expect(await createPaymentMethod("maayan", draft("ויזה"))).toMatchObject({ ok: true });
    expect(await createPaymentMethod("dor", draft("ויזה"))).toEqual({
      ok: false,
      reason: "nameTaken",
    });
    expect((await listPaymentMethods("dor")).map((item) => item.name)).toEqual(["ויזה"]);
  });

  it("can't be renamed or turned off by the other member", async () => {
    const result = await createPaymentMethod("dor", draft("ויזה"));
    if (!result.ok) throw new Error("not created");
    const { id, version } = result.item;
    expect(await renamePaymentMethod("maayan", id, version, draft("שלי"))).toEqual({
      ok: false,
      reason: "notFound",
    });
    expect(await setPaymentMethodActive("maayan", id, version, false)).toEqual({
      ok: false,
      reason: "notFound",
    });
    expect((await listPaymentMethods("dor"))[0]).toMatchObject({ name: "ויזה", isActive: true });
  });

  it("can't turn off a member's last active one, and offer to turn back on by name", async () => {
    const first = await createPaymentMethod("dor", draft("ויזה"));
    const second = await createPaymentMethod("dor", draft("מזומן"));
    if (!first.ok || !second.ok) throw new Error("not created");
    expect(await setPaymentMethodActive("dor", first.item.id, 1, false)).toMatchObject({
      ok: true,
    });
    expect(await setPaymentMethodActive("dor", second.item.id, 1, false)).toEqual({
      ok: false,
      reason: "lastActive",
    });
    expect(await createPaymentMethod("dor", draft("ויזה"))).toMatchObject({
      ok: false,
      reason: "inactiveNameTaken",
      item: { id: first.item.id, isActive: false },
    });
    expect(await renamePaymentMethod("dor", second.item.id, 1, draft("ויזה"))).toEqual({
      ok: false,
      reason: "renameToInactiveName",
    });
  });

  it("raise the revision on every change", async () => {
    const before = await currentRevision();
    const result = await createPaymentMethod("dor", draft("ויזה"));
    if (!result.ok) throw new Error("not created");
    await renamePaymentMethod("dor", result.item.id, 1, draft("ויזה זהב"));
    expect(await currentRevision()).toBe(before + 2);
  });
});
