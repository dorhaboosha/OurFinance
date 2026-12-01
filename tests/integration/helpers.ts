import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { assertTestDatabase } from "./test-database";

/**
 * Empties every table. TRUNCATE skips the no-delete triggers. Checks first that the
 * client is connected to the test database, whatever the environment says.
 */
export async function resetDatabase() {
  const [{ db }] = await prisma.$queryRaw<{ db: string }[]>`select current_database() as db`;
  assertTestDatabase(db);
  await prisma.$executeRawUnsafe(
    `TRUNCATE "notification", "transaction_audit_event", "transaction", "payment_method",
      "category", "member", "data_state",
      "rate_limit", "verification", "account", "session", "user" CASCADE`,
  );
}

/** The two members, as the seed creates them. */
export async function createMembers() {
  await prisma.member.createMany({ data: [{ key: "dor" }, { key: "maayan" }] });
}

/** Creates a user row as Better Auth would after a sign-in. */
export function createUser(configKey: string, email = `${configKey}@example.com`) {
  return prisma.user.create({
    data: { id: crypto.randomUUID(), name: "Google name", email, emailVerified: true, configKey },
  });
}

/** Creates a category with sensible defaults (an expense category). */
export function createCategory(
  data: Partial<Pick<Prisma.CategoryUncheckedCreateInput, "type" | "name" | "normalizedName">> = {},
) {
  const name = data.name ?? "סופר";
  return prisma.category.create({
    data: {
      type: data.type ?? "EXPENSE",
      name,
      normalizedName: data.normalizedName ?? name,
      sortOrder: 0,
    },
  });
}

/** Creates a payment method for a member, with sensible defaults. */
export function createPaymentMethod(memberKey: string, name = "כרטיס אשראי") {
  return prisma.paymentMethod.create({
    data: { memberKey, name, normalizedName: name, sortOrder: 0 },
  });
}

/**
 * Members, an expense and an income category, and a payment method for each member:
 * what a transaction needs.
 */
export async function createBasics() {
  await createMembers();
  const expense = await createCategory({ type: "EXPENSE", name: "סופר" });
  const income = await createCategory({ type: "INCOME", name: "משכורת" });
  const dorCard = await createPaymentMethod("dor");
  const maayanCard = await createPaymentMethod("maayan");
  return { expense, income, dorCard, maayanCard };
}

type Basics = Awaited<ReturnType<typeof createBasics>>;

/**
 * Creates a transaction: by default Dor's personal expense of 350 ₪ on 2026-11-01.
 * Overrides are written as given, so a test can write what the app never would.
 */
export function createTransaction(
  basics: Basics,
  overrides: Partial<Prisma.TransactionUncheckedCreateInput> = {},
) {
  return prisma.transaction.create({
    data: {
      type: "EXPENSE",
      amountAgorot: 35_000,
      transactionDate: new Date("2026-11-01"),
      categoryId: basics.expense.id,
      scope: "PERSONAL",
      ownerKey: "dor",
      paidByKey: "dor",
      paymentMethodId: basics.dorCard.id,
      createdByKey: "dor",
      ...overrides,
    },
  });
}
