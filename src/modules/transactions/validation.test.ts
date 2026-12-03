import { describe, expect, it } from "vitest";
import { type TransactionInput, validateTransaction } from "./validation";

const TODAY = "2026-12-04";

const input: TransactionInput = {
  type: "EXPENSE",
  amount: "350.50",
  date: "2026-12-01",
  categoryId: "c1",
  scope: "SHARED",
  paidByKey: "maayan",
  paymentMethodId: "p1",
  description: "  קניות לשבת ",
};

const errorsOf = (change: Record<string, unknown>) => {
  const result = validateTransaction({ ...input, ...change }, TODAY);
  return result.ok ? null : result.errors;
};

describe("validateTransaction", () => {
  it("cleans a valid transaction", () => {
    expect(validateTransaction(input, TODAY)).toEqual({
      ok: true,
      data: {
        type: "EXPENSE",
        amountAgorot: 35_050,
        date: "2026-12-01",
        categoryId: "c1",
        scope: "SHARED",
        paidByKey: "maayan",
        paymentMethodId: "p1",
        description: "קניות לשבת",
      },
    });
  });

  it("saves an empty description as none", () => {
    expect(validateTransaction({ ...input, description: "   " }, TODAY)).toMatchObject({
      data: { description: null },
    });
  });

  it.each([
    ["amount", "", "amountRequired"],
    ["amount", "1,200", "amountFormat"],
    ["amount", "1.234", "amountFormat"],
    ["amount", "0", "amountRange"],
    ["amount", "1000000.01", "amountRange"],
    ["date", "", "dateRequired"],
    ["date", "2026-02-30", "dateRequired"],
    ["date", "2019-12-31", "dateTooEarly"],
    ["date", "2026-12-05", "dateInFuture"],
    ["categoryId", "", "categoryRequired"],
    ["paymentMethodId", "", "paymentMethodRequired"],
    ["description", "א".repeat(201), "descriptionTooLong"],
    ["type", "GIFT", "invalid"],
    ["scope", "", "invalid"],
    ["paidByKey", "stranger", "invalid"],
    ["amount", 350, "amountRequired"],
  ])("refuses %s %j: %s", (field, value, code) => {
    expect(errorsOf({ [field]: value })).toEqual({ [field]: code });
  });

  it("accepts the edges of each range", () => {
    for (const change of [
      { amount: "0.01" },
      { amount: "1000000" },
      { date: "2020-01-01" },
      { date: TODAY },
      { description: "😀".repeat(200) },
    ]) {
      expect(errorsOf(change), JSON.stringify(change)).toBeNull();
    }
  });

  it("reports every wrong field at once, and survives input that isn't a form", () => {
    expect(errorsOf({ amount: "", categoryId: "" })).toEqual({
      amount: "amountRequired",
      categoryId: "categoryRequired",
    });
    for (const bad of [null, undefined, "text", 5]) {
      expect(validateTransaction(bad, TODAY)).toEqual({ ok: false, errors: { type: "invalid" } });
    }
  });
});
