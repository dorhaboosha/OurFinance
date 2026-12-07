"use server";

import { refresh } from "next/cache";
import { localDate } from "@/lib/dates";
import { requireUser } from "@/modules/auth/current-user";
import { notifyDataChanged } from "@/modules/realtime/server";
import {
  type SaveResult,
  createTransaction,
  deleteTransaction,
  updateTransaction,
} from "@/modules/transactions/transactions";
import { validateTransaction } from "@/modules/transactions/validation";

// Creating, editing and deleting transactions (spec 5, 13.3). Each action checks the
// session on the server first. The results are codes; the form and the delete dialog show
// their messages (messages.transactionErrors, messages.transactionGone).

export async function createTransactionAction(input: unknown): Promise<SaveResult> {
  const user = await requireUser();
  const validation = validateTransaction(input, localDate());
  if (!validation.ok) return { ok: false, reason: "invalid", errors: validation.errors };
  return done(await createTransaction(user.key, validation.data));
}

export async function updateTransactionAction(
  id: unknown,
  version: unknown,
  input: unknown,
): Promise<SaveResult> {
  const user = await requireUser();
  if (!isId(id) || !isVersion(version)) return { ok: false, reason: "notFound" };
  const validation = validateTransaction(input, localDate());
  if (!validation.ok) return { ok: false, reason: "invalid", errors: validation.errors };
  return done(await updateTransaction(user.key, id, version, validation.data));
}

/** The screen then leaves the transaction's page, so on success nothing is refreshed here. */
export async function deleteTransactionAction(id: unknown, version: unknown): Promise<SaveResult> {
  const user = await requireUser();
  if (!isId(id) || !isVersion(version)) return { ok: false, reason: "notFound" };
  const result = await deleteTransaction(user.key, id, version);
  if (!result.ok) return done(result);
  notifyDataChanged();
  return result;
}

/**
 * Re-renders the page: to show the change, or what changed meanwhile. A transaction that
 * is gone keeps its open form, with what was typed (spec 28). A saved change also tells
 * the other screens (spec 15.1).
 */
function done(result: SaveResult): SaveResult {
  if (result.ok) notifyDataChanged();
  refresh();
  return result;
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 64;
}

function isVersion(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 1;
}
