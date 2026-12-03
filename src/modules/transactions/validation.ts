import { z } from "zod";
import { appConfig } from "@/config/app.config";
import { type LocalDate, isLocalDate } from "@/lib/dates";
import { parseAmount } from "@/lib/money";
import type { TransactionScope, TransactionType } from "./types";

// What the transaction form sends (spec 5.4). The same check runs in the form and on the
// server. Errors are codes; the UI shows messages.transactionErrors.<code>. Whether the
// category and payment method exist, fit and are active is checked against the database.

/** The form's fields, as typed. */
export type TransactionInput = {
  type: string;
  amount: string;
  date: string;
  categoryId: string;
  scope: string;
  paidByKey: string;
  paymentMethodId: string;
  description: string;
};

export type TransactionField = keyof TransactionInput;

export type TransactionErrorCode =
  | "invalid"
  | "amountRequired"
  | "amountFormat"
  | "amountRange"
  | "dateRequired"
  | "dateTooEarly"
  | "dateInFuture"
  | "categoryRequired"
  | "categoryUnavailable"
  | "paymentMethodRequired"
  | "paymentMethodUnavailable"
  | "descriptionTooLong";

export type TransactionFieldErrors = Partial<Record<TransactionField, TransactionErrorCode>>;

/** A checked transaction, before the ownership rules (ownership.ts). */
export type TransactionData = {
  type: TransactionType;
  amountAgorot: number;
  date: LocalDate;
  categoryId: string;
  scope: TransactionScope;
  paidByKey: string;
  paymentMethodId: string;
  description: string | null;
};

const { limits } = appConfig;

const code = (value: TransactionErrorCode) => value;

const id = (required: TransactionErrorCode) =>
  z.string({ error: required }).min(1, { error: required }).max(64, { error: "invalid" });

function transactionSchema(today: LocalDate) {
  return z.object({
    type: z.enum(["EXPENSE", "INCOME"], { error: code("invalid") }),
    amount: z.string({ error: code("amountRequired") }).transform((typed, ctx) => {
      const fail = (message: TransactionErrorCode) => {
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      };
      if (typed.trim() === "") return fail("amountRequired");
      const agorot = parseAmount(typed);
      if (agorot === null) return fail("amountFormat");
      if (agorot < limits.amountMinAgorot || agorot > limits.amountMaxAgorot) {
        return fail("amountRange");
      }
      return agorot;
    }),
    date: z
      .string({ error: code("dateRequired") })
      .refine(isLocalDate, { error: code("dateRequired"), abort: true })
      .refine((date) => date >= limits.minTransactionDate, { error: code("dateTooEarly") })
      .refine((date) => date <= today, { error: code("dateInFuture") }),
    categoryId: id("categoryRequired"),
    scope: z.enum(["PERSONAL", "SHARED"], { error: code("invalid") }),
    paidByKey: z
      .string({ error: code("invalid") })
      .refine((key) => appConfig.users.some((user) => user.key === key), {
        error: code("invalid"),
      }),
    paymentMethodId: id("paymentMethodRequired"),
    description: z
      .string({ error: code("invalid") })
      .transform((text) => text.normalize("NFC").trim())
      // The length the database checks: code points, not UTF-16 units.
      .refine((text) => [...text].length <= limits.descriptionMaxLength, {
        error: code("descriptionTooLong"),
      })
      .transform((text) => text || null),
  });
}

/** Checks what was typed. `today` is Israel's date (localDate()). */
export function validateTransaction(
  input: unknown,
  today: LocalDate,
): { ok: true; data: TransactionData } | { ok: false; errors: TransactionFieldErrors } {
  const result = transactionSchema(today).safeParse(input);
  if (result.success) {
    const { amount, ...data } = result.data;
    return { ok: true, data: { ...data, amountAgorot: amount } };
  }
  const errors: TransactionFieldErrors = {};
  for (const issue of result.error.issues) {
    // Not an object at all: no field to blame, so the first one.
    const field = (issue.path[0] ?? "type") as TransactionField;
    errors[field] ??= issue.path.length ? (issue.message as TransactionErrorCode) : "invalid";
  }
  return { ok: false, errors };
}
