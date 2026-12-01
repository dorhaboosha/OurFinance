import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { seedDatabase } from "@/modules/seed/seed";
import { resetDatabase } from "./helpers";

beforeEach(resetDatabase);

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

function categoryNames(type: "EXPENSE" | "INCOME") {
  return prisma.category
    .findMany({ where: { type }, orderBy: { sortOrder: "asc" } })
    .then((categories) => categories.map((category) => category.name));
}

describe("seedDatabase", () => {
  it("creates the two members, with the default names and notifications on", async () => {
    expect(await seedDatabase(prisma)).toEqual({ createdMembers: 2, createdCategories: 16 });
    expect(await prisma.member.findMany({ orderBy: { key: "asc" } })).toMatchObject([
      { key: "dor", displayName: null, notificationsEnabled: true },
      { key: "maayan", displayName: null, notificationsEnabled: true },
    ]);
  });

  it("creates the default categories of each type, in order (spec 6.1)", async () => {
    await seedDatabase(prisma);
    expect(await categoryNames("EXPENSE")).toEqual([
      "שכר דירה",
      "חשמל",
      "מים",
      "גז",
      "סופר",
      "קניות לבית",
      "אוטובוס",
      "מסעדות ובילויים",
      "מנויים",
      "בגדים",
      "שונות",
    ]);
    expect(await categoryNames("INCOME")).toEqual([
      "משכורת",
      "בייביסיטר",
      "מתנות",
      "החזרים",
      "שונות",
    ]);
    const categories = await prisma.category.findMany();
    expect(categories.every((category) => category.isActive && category.version === 1)).toBe(true);
  });

  it("creates the data_state row at revision 0, and no payment methods", async () => {
    await seedDatabase(prisma);
    expect(await prisma.dataState.findMany()).toEqual([{ id: 1, revision: 0 }]);
    expect(await prisma.paymentMethod.count()).toBe(0);
  });

  it("does nothing the second time", async () => {
    await seedDatabase(prisma);
    expect(await seedDatabase(prisma)).toEqual({ createdMembers: 0, createdCategories: 0 });
    expect(await prisma.member.count()).toBe(2);
    expect(await prisma.category.count()).toBe(16);
    expect(await prisma.dataState.count()).toBe(1);
  });

  it("keeps the users' changes: names, notifications, categories and the revision", async () => {
    await seedDatabase(prisma);
    await prisma.member.update({
      where: { key: "maayan" },
      data: { displayName: "מעייני", notificationsEnabled: false },
    });
    await prisma.category.update({
      where: { type_normalizedName: { type: "EXPENSE", normalizedName: "גז" } },
      data: { isActive: false },
    });
    await prisma.category.update({
      where: { type_normalizedName: { type: "EXPENSE", normalizedName: "סופר" } },
      data: { name: "סופרמרקט", normalizedName: "סופרמרקט" },
    });
    await prisma.dataState.update({ where: { id: 1 }, data: { revision: 7 } });

    await seedDatabase(prisma);

    expect(await prisma.member.findUniqueOrThrow({ where: { key: "maayan" } })).toMatchObject({
      displayName: "מעייני",
      notificationsEnabled: false,
    });
    const expenses = await categoryNames("EXPENSE");
    expect(expenses).toHaveLength(11);
    expect(expenses).toContain("סופרמרקט");
    expect(expenses).not.toContain("סופר");
    expect(
      await prisma.category.findFirstOrThrow({ where: { normalizedName: "גז" } }),
    ).toMatchObject({ isActive: false });
    expect((await prisma.dataState.findUniqueOrThrow({ where: { id: 1 } })).revision).toBe(7);
  });

  it("adds a member that is missing, without touching the existing one", async () => {
    await prisma.member.create({ data: { key: "dor", displayName: "דורי" } });
    expect(await seedDatabase(prisma)).toMatchObject({ createdMembers: 1 });
    expect(await prisma.member.findUniqueOrThrow({ where: { key: "dor" } })).toMatchObject({
      displayName: "דורי",
    });
  });
});
