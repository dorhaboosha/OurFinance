"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { appConfig } from "@/config/app.config";
import { requireUser } from "@/modules/auth/current-user";
import { createCategory, renameCategory, setCategoryActive } from "@/modules/categories/categories";
import {
  getPartner,
  markWelcomed,
  setNotificationsEnabled,
  updateDisplayName,
} from "@/modules/members/members";
import { validateName } from "@/modules/names/validate-name";
import type { NamedItem, NamedItemResult } from "@/modules/named-items/types";
import {
  createPaymentMethod,
  renamePaymentMethod,
  setPaymentMethodActive,
} from "@/modules/payment-methods/payment-methods";
import { notifyDataChanged } from "@/modules/realtime/server";

// The settings (spec 18) and the first-login screen (spec 7.1). Each action checks the
// session on the server first: they are reachable by direct POST, not only from the UI.
// Payment-method actions act only on the signed-in member's own list.

/** What a form or a list shows after an action. */
export type ItemActionResult =
  | { ok: true; item: NamedItem }
  /** A message for the name field. */
  | { ok: false; fieldError: string }
  /** A message for the form or list; with an inactive item that has the name, an offer
   * to turn it back on (spec 6.2). */
  | { ok: false; message: string; reactivate?: NamedItem };

export type DisplayNameResult = { ok: true; name: string } | { ok: false; fieldError: string };

type ItemKind = "category" | "paymentMethod";

const MAX_LENGTH: Record<ItemKind, number> = {
  category: appConfig.limits.categoryNameMaxLength,
  paymentMethod: appConfig.limits.paymentMethodNameMaxLength,
};

// ---- Profile and notifications ----

export async function updateDisplayNameAction(input: unknown): Promise<DisplayNameResult> {
  const user = await requireUser();
  const max = appConfig.limits.displayNameMaxLength;
  const validation = validateName(input, max);
  if (!validation.ok) return { ok: false, fieldError: await nameError(validation.error, max) };
  const result = await updateDisplayName(user.key, validation.name);
  refresh();
  if (result.ok) {
    notifyDataChanged();
    return { ok: true, name: validation.name };
  }
  const t = await getTranslations("settings.profile");
  const partner = await getPartner(user.key);
  return { ok: false, fieldError: t("nameTaken", { name: partner.displayName }) };
}

export async function setNotificationsAction(enabled: unknown): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (typeof enabled !== "boolean") return { ok: false };
  await setNotificationsEnabled(user.key, enabled);
  refresh();
  return { ok: true };
}

// ---- Categories (shared: both users manage them) ----

export async function createCategoryAction(
  type: unknown,
  name: unknown,
): Promise<ItemActionResult> {
  await requireUser();
  if (type !== "EXPENSE" && type !== "INCOME") return failure("category", "notFound");
  const validation = validateName(name, MAX_LENGTH.category);
  if (!validation.ok) return invalidName("category", validation.error);
  return done("category", await createCategory(type, draftOf(validation)));
}

export async function renameCategoryAction(
  id: unknown,
  version: unknown,
  name: unknown,
): Promise<ItemActionResult> {
  await requireUser();
  if (!isId(id) || !isVersion(version)) return failure("category", "notFound");
  const validation = validateName(name, MAX_LENGTH.category);
  if (!validation.ok) return invalidName("category", validation.error);
  return done("category", await renameCategory(id, version, draftOf(validation)));
}

export async function setCategoryActiveAction(
  id: unknown,
  version: unknown,
  active: unknown,
): Promise<ItemActionResult> {
  await requireUser();
  if (!isId(id) || !isVersion(version) || typeof active !== "boolean") {
    return failure("category", "notFound");
  }
  return done("category", await setCategoryActive(id, version, active));
}

// ---- Payment methods (each user's own) ----

export async function createPaymentMethodAction(name: unknown): Promise<ItemActionResult> {
  const user = await requireUser();
  const validation = validateName(name, MAX_LENGTH.paymentMethod);
  if (!validation.ok) return invalidName("paymentMethod", validation.error);
  return done("paymentMethod", await createPaymentMethod(user.key, draftOf(validation)));
}

export async function renamePaymentMethodAction(
  id: unknown,
  version: unknown,
  name: unknown,
): Promise<ItemActionResult> {
  const user = await requireUser();
  if (!isId(id) || !isVersion(version)) return failure("paymentMethod", "notFound");
  const validation = validateName(name, MAX_LENGTH.paymentMethod);
  if (!validation.ok) return invalidName("paymentMethod", validation.error);
  return done(
    "paymentMethod",
    await renamePaymentMethod(user.key, id, version, draftOf(validation)),
  );
}

export async function setPaymentMethodActiveAction(
  id: unknown,
  version: unknown,
  active: unknown,
): Promise<ItemActionResult> {
  const user = await requireUser();
  if (!isId(id) || !isVersion(version) || typeof active !== "boolean") {
    return failure("paymentMethod", "notFound");
  }
  return done("paymentMethod", await setPaymentMethodActive(user.key, id, version, active));
}

// ---- First login (spec 7.1) ----

/** Leaves the first-login screen, whether payment methods were added or not. */
export async function finishWelcomeAction(): Promise<void> {
  const user = await requireUser();
  await markWelcomed(user.key);
  redirect("/");
}

// ---- Helpers ----

/**
 * Re-renders the page after every outcome: on success to show the change, on failure to
 * show what changed meanwhile (the message says the latest data was loaded). A saved
 * change also tells the other screens (spec 15.1).
 */
async function done(kind: ItemKind, result: NamedItemResult): Promise<ItemActionResult> {
  refresh();
  if (result.ok) {
    notifyDataChanged();
    return result;
  }
  if (result.reason === "nameTaken" || result.reason === "renameToInactiveName") {
    const t = await getTranslations(`itemErrors.${kind}`);
    return { ok: false, fieldError: t(result.reason) };
  }
  if (result.reason === "inactiveNameTaken") {
    const t = await getTranslations(`itemErrors.${kind}`);
    return { ok: false, message: t("inactiveNameTaken"), reactivate: result.item };
  }
  return failure(kind, result.reason);
}

async function failure(
  kind: ItemKind,
  reason: "notFound" | "stale" | "lastActive",
): Promise<ItemActionResult> {
  const t = await getTranslations(`itemErrors.${kind}`);
  return { ok: false, message: t(reason) };
}

async function invalidName(kind: ItemKind, code: "required" | "tooLong") {
  return { ok: false as const, fieldError: await nameError(code, MAX_LENGTH[kind]) };
}

async function nameError(code: "required" | "tooLong", max: number) {
  const t = await getTranslations("nameErrors");
  return t(code, { max });
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 64;
}

function isVersion(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 1;
}

/** Only what is stored: the clean name and its normalized form. */
function draftOf({ name, normalizedName }: { name: string; normalizedName: string }) {
  return { name, normalizedName };
}
