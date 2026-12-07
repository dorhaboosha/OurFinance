import type { LocalDate } from "@/lib/dates";
import { amountToInput } from "@/lib/money";
import type { FormOptions, TransactionView } from "./types";
import type { TransactionInput } from "./validation";

// The transaction form's behavior (spec 5.3), kept out of the component so it can be
// tested.

/** A new transaction: a personal expense of the signed-in member, today. */
export function newFormValues(userKey: string, today: LocalDate): TransactionInput {
  return {
    type: "EXPENSE",
    amount: "",
    date: today,
    categoryId: "",
    scope: "PERSONAL",
    paidByKey: userKey,
    paymentMethodId: "",
    description: "",
  };
}

/** An existing transaction, as the form shows it. */
export function formValuesOf(transaction: TransactionView): TransactionInput {
  return {
    type: transaction.type,
    amount: amountToInput(transaction.amountAgorot),
    date: transaction.date,
    categoryId: transaction.category.id,
    scope: transaction.scope,
    paidByKey: transaction.paidByKey,
    paymentMethodId: transaction.paymentMethod.id,
    description: transaction.description ?? "",
  };
}

/**
 * The options, plus the category and payment method the edited transaction already has:
 * they can stay even when turned off since (spec 5.3).
 */
export function withSavedOptions(options: FormOptions, saved?: TransactionView): FormOptions {
  if (!saved) return options;
  const { category, paymentMethod } = saved;
  const has = (items: { id: string }[], id: string) => items.some((item) => item.id === id);
  return {
    ...options,
    categories: has(options.categories, category.id)
      ? options.categories
      : [...options.categories, { ...category, type: saved.type }],
    paymentMethods: has(options.paymentMethods, paymentMethod.id)
      ? options.paymentMethods
      : [...options.paymentMethods, { ...paymentMethod, memberKey: saved.paidByKey }],
  };
}

/**
 * The form as it shows and is sent, from what was chosen so far: the categories of the
 * chosen type; a personal transaction is always the signed-in member's; the payment
 * methods of whoever paid. A choice that no longer fits (or was turned off meanwhile)
 * shows as not chosen, and is back if the change is undone.
 */
export function resolveForm(chosen: TransactionInput, options: FormOptions) {
  const paidByKey = chosen.scope === "PERSONAL" ? options.userKey : chosen.paidByKey;
  const categories = options.categories.filter((category) => category.type === chosen.type);
  const paymentMethods = options.paymentMethods.filter((method) => method.memberKey === paidByKey);
  const keep = (id: string, items: { id: string }[]) =>
    items.some((item) => item.id === id) ? id : "";
  const values: TransactionInput = {
    ...chosen,
    paidByKey,
    categoryId: keep(chosen.categoryId, categories),
    paymentMethodId: keep(chosen.paymentMethodId, paymentMethods),
  };
  return { values, categories, paymentMethods };
}

/**
 * The transaction changed under the open form: a field the user hasn't touched takes the
 * new value, and what they changed stays.
 */
export function mergeLatest(
  chosen: TransactionInput,
  loaded: TransactionInput,
  latest: TransactionInput,
): TransactionInput {
  const merged = { ...chosen };
  for (const field of Object.keys(merged) as (keyof TransactionInput)[]) {
    if (chosen[field] === loaded[field]) merged[field] = latest[field];
  }
  return merged;
}

/**
 * Whether the user and the other member changed the same field, differently. Then the
 * other change isn't taken silently: the save is refused and says so (spec 28).
 */
export function overlaps(
  chosen: TransactionInput,
  loaded: TransactionInput,
  latest: TransactionInput,
): boolean {
  return (Object.keys(chosen) as (keyof TransactionInput)[]).some(
    (field) =>
      chosen[field] !== loaded[field] &&
      latest[field] !== loaded[field] &&
      chosen[field] !== latest[field],
  );
}
