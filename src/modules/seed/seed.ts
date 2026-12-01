import type { PrismaClient } from "@/generated/prisma/client";
import { appConfig } from "@/config/app.config";
import { defaultCategoryRows } from "@/modules/categories/defaults";

export type SeedResult = { createdMembers: number; createdCategories: number };

/**
 * Prepares the database (spec 20.3). Safe to run again, on every production deploy:
 * - data_state: created at revision 0 if missing, never reset.
 * - members: one per user in app.config.ts, created if missing. An existing member is
 *   left as is (its display name and notification setting are the user's).
 * - categories: the defaults, only while there are none at all, so it never brings back
 *   a category the users turned off or undoes a rename.
 * No payment methods: they are the users' own and never in the code (spec 7.1).
 */
export async function seedDatabase(db: PrismaClient): Promise<SeedResult> {
  return db.$transaction(async (tx) => {
    await tx.dataState.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
    const members = await tx.member.createMany({
      data: appConfig.users.map((user) => ({ key: user.key })),
      skipDuplicates: true,
    });
    let createdCategories = 0;
    if ((await tx.category.count()) === 0) {
      createdCategories = (await tx.category.createMany({ data: defaultCategoryRows() })).count;
    }
    return { createdMembers: members.count, createdCategories };
  });
}
