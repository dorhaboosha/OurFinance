import { describe, expect, it } from "vitest";
import {
  formValuesOf,
  mergeLatest,
  newFormValues,
  overlaps,
  resolveForm,
  withSavedOptions,
} from "./form";
import { type TransactionSnapshot, changesBetween, snapshotOf } from "./history";
import { editAction, withOwner } from "./ownership";
import type { FormOptions, TransactionView } from "./types";
import type { TransactionData } from "./validation";

const options: FormOptions = {
  userKey: "dor",
  members: [
    { key: "dor", displayName: "דור" },
    { key: "maayan", displayName: "מעיין" },
  ],
  categories: [
    { id: "food", name: "סופר", type: "EXPENSE", isActive: true },
    { id: "salary", name: "משכורת", type: "INCOME", isActive: true },
  ],
  paymentMethods: [
    { id: "dor-card", name: "ויזה", memberKey: "dor", isActive: true },
    { id: "maayan-card", name: "ויזה", memberKey: "maayan", isActive: true },
  ],
};

const saved: TransactionView = {
  id: "t1",
  type: "EXPENSE",
  amountAgorot: 35_000,
  date: "2026-11-01",
  category: { id: "food", name: "סופר", isActive: true },
  scope: "SHARED",
  paidByKey: "maayan",
  paymentMethod: { id: "maayan-card", name: "ויזה", isActive: true },
  description: null,
  createdByKey: "dor",
  createdAt: new Date("2026-11-01T10:00:00Z"),
  version: 1,
};

describe("ownership (spec 3.4)", () => {
  const data: TransactionData = {
    type: "EXPENSE",
    amountAgorot: 100,
    date: "2026-11-01",
    categoryId: "food",
    scope: "PERSONAL",
    paidByKey: "maayan",
    paymentMethodId: "x",
    description: null,
  };

  it("a personal transaction belongs to whoever saves it, whatever was sent", () => {
    expect(withOwner(data, "dor")).toMatchObject({ ownerKey: "dor", paidByKey: "dor" });
  });

  it("a shared one has no owner and keeps who paid", () => {
    expect(withOwner({ ...data, scope: "SHARED" }, "dor")).toMatchObject({
      ownerKey: null,
      paidByKey: "maayan",
    });
  });

  it("only shared transactions have history, starting when they become shared", () => {
    expect(editAction("PERSONAL", "PERSONAL")).toBeNull();
    expect(editAction("PERSONAL", "SHARED")).toBe("SHARE");
    expect(editAction("SHARED", "SHARED")).toBe("UPDATE");
    expect(editAction("SHARED", "PERSONAL")).toBe("UNSHARE");
  });
});

describe("the form (spec 5.3)", () => {
  const start = newFormValues("dor", "2026-12-04");

  it("starts as the user's own expense today", () => {
    expect(start).toMatchObject({
      type: "EXPENSE",
      date: "2026-12-04",
      scope: "PERSONAL",
      paidByKey: "dor",
    });
  });

  it("offers the type's categories, and drops one that doesn't fit", () => {
    const expense = { ...start, categoryId: "food" };
    expect(resolveForm(expense, options).values.categoryId).toBe("food");
    const income = resolveForm({ ...expense, type: "INCOME" }, options);
    expect(income.categories.map((item) => item.id)).toEqual(["salary"]);
    expect(income.values.categoryId).toBe("");
  });

  it("offers the payment methods of whoever paid, and drops one that doesn't fit", () => {
    const mine = { ...start, scope: "SHARED", paymentMethodId: "dor-card" };
    expect(resolveForm(mine, options).values.paymentMethodId).toBe("dor-card");
    const hers = resolveForm({ ...mine, paidByKey: "maayan" }, options);
    expect(hers.paymentMethods.map((item) => item.id)).toEqual(["maayan-card"]);
    expect(hers.values.paymentMethodId).toBe("");
  });

  it("made personal, a transaction the partner paid becomes the user's and needs their payment method", () => {
    const { values } = resolveForm({ ...formValuesOf(saved), scope: "PERSONAL" }, options);
    expect(values).toMatchObject({ paidByKey: "dor", paymentMethodId: "", categoryId: "food" });
  });

  it("keeps the saved category and payment method after they are turned off", () => {
    const off: FormOptions = { ...options, categories: [], paymentMethods: [] };
    const edited: TransactionView = {
      ...saved,
      category: { ...saved.category, isActive: false },
      paymentMethod: { ...saved.paymentMethod, isActive: false },
    };
    const { values, categories } = resolveForm(formValuesOf(edited), withSavedOptions(off, edited));
    expect(values).toEqual(formValuesOf(edited));
    expect(categories).toEqual([{ id: "food", name: "סופר", type: "EXPENSE", isActive: false }]);
    // A new transaction isn't offered them.
    expect(resolveForm(start, withSavedOptions(off)).categories).toEqual([]);
  });

  it("takes the latest values, except where the user changed them", () => {
    const loaded = formValuesOf(saved);
    const chosen = { ...loaded, amount: "400" };
    const latest = { ...loaded, amount: "360", description: "חדש" };
    expect(mergeLatest(chosen, loaded, latest)).toEqual({ ...latest, amount: "400" });
  });

  it("tells when both changed the same field, differently", () => {
    const loaded = formValuesOf(saved);
    const chosen = { ...loaded, amount: "400" };
    expect(overlaps(chosen, loaded, { ...loaded, amount: "360" })).toBe(true);
    // Different fields, or the same new value: nothing is lost.
    expect(overlaps(chosen, loaded, { ...loaded, description: "חדש" })).toBe(false);
    expect(overlaps(chosen, loaded, { ...loaded, amount: "400" })).toBe(false);
    expect(overlaps(loaded, loaded, { ...loaded, amount: "360" })).toBe(false);
  });
});

describe("history (spec 13.2)", () => {
  const before: TransactionSnapshot = snapshotOf(saved);

  it("keeps the transaction's details only", () => {
    expect(before).toEqual({
      type: "EXPENSE",
      amountAgorot: 35_000,
      date: "2026-11-01",
      category: { id: "food", name: "סופר" },
      scope: "SHARED",
      paidByKey: "maayan",
      paymentMethod: { id: "maayan-card", name: "ויזה" },
      description: null,
    });
  });

  it("records the fields that changed, before and after, with names", () => {
    const after = {
      ...before,
      amountAgorot: 40_000,
      category: { id: "home", name: "קניות לבית" },
    };
    expect(changesBetween(before, after)).toEqual({
      amountAgorot: { from: 35_000, to: 40_000 },
      category: { from: { id: "food", name: "סופר" }, to: { id: "home", name: "קניות לבית" } },
    });
  });

  it("doesn't count a rename as a change", () => {
    const renamed = { ...before, category: { id: "food", name: "סופרמרקט" } };
    expect(changesBetween(before, renamed)).toEqual({});
  });
});
