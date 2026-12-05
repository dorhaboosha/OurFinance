import { expect, it } from "vitest";
import { formatMoney } from "@/lib/money";
import { describeChanges, describeTransaction } from "./describe";
import type { TransactionSnapshot } from "./history";

// A stand-in for t(): the key and its values, so the test sees what's looked up.
const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key}(${Object.values(values).join(",")})` : key;
const nameOf = (key: string) => ({ dor: "דור", maayan: "מעיין" })[key] ?? key;

const snapshot: TransactionSnapshot = {
  type: "EXPENSE",
  amountAgorot: 35_000,
  date: "2026-11-01",
  category: { id: "c", name: "סופר" },
  scope: "SHARED",
  paidByKey: "dor",
  paymentMethod: { id: "p", name: "ויזה" },
  description: null,
};

it("describes a transaction by the fields given, leaving out a missing description", () => {
  const fields = ["amountAgorot", "category", "date", "paymentMethod", "description"] as const;
  expect(describeTransaction(snapshot, fields, t, nameOf)).toBe(
    `${formatMoney(35_000)} · סופר · 1.11.2026 · ויזה`,
  );
  expect(describeTransaction({ ...snapshot, description: "שוק" }, fields, t, nameOf)).toBe(
    `${formatMoney(35_000)} · סופר · 1.11.2026 · ויזה · שוק`,
  );
});

it("describes each change, in the order of the transaction's page", () => {
  expect(
    describeChanges(
      {
        description: { from: null, to: "שוק" },
        paidByKey: { from: "dor", to: "maayan" },
        amountAgorot: { from: 30_000, to: 35_000 },
      },
      t,
      nameOf,
    ),
  ).toEqual([
    `change(fields.amountAgorot,${formatMoney(30_000)},${formatMoney(35_000)})`,
    "change(fields.paidByKey,דור,מעיין)",
    "change(fields.description,none,שוק)",
  ]);
});
