// Better Auth hooks that keep the app limited to the two allowed users, as in OurBasket.
// Kept separate from the Better Auth config so they can be tested directly.

import { prisma } from "@/lib/prisma";
import { findAllowedUserKey } from "./allowlist";

/** Error codes Better Auth puts in the redirect (/login?error=<code>). */
export const NOT_ALLOWED = "not_allowed";
export const EMAIL_NOT_VERIFIED = "email_not_verified";

/**
 * user.validateUserInfo: runs before a user is created, before an account is linked,
 * and on every Google sign-in, with what Google returned just now. Both conditions
 * must hold (spec 3.2): Google says the email is verified (email_verified = true), and
 * it is one of the two allowed emails. Otherwise no user and no session are created.
 */
export function rejectUnlistedOrUnverified({
  user,
}: {
  user: { email?: unknown; emailVerified?: unknown };
}) {
  const email = typeof user.email === "string" ? user.email : undefined;
  if (!findAllowedUserKey(email)) return { error: NOT_ALLOWED };
  if (user.emailVerified !== true) return { error: EMAIL_NOT_VERIFIED };
}

/**
 * databaseHooks.user.create.before: link the new user to their entry in app.config.ts.
 * If that entry's email was changed to another Google account, the old user row still
 * holds the key; it can never sign in again (its email is no longer allowed), so it is
 * removed, with its sessions and accounts, and the key passes to the new account.
 * Nothing else is lost: the business data belongs to the member, not to the user row
 * (spec 3.1).
 */
export async function assignConfigKey<T extends { email: string }>(user: T) {
  const configKey = findAllowedUserKey(user.email);
  if (!configKey) return false;
  await prisma.user.deleteMany({
    where: { configKey, email: { not: user.email.toLowerCase() } },
  });
  return { data: { ...user, configKey } };
}

/**
 * databaseHooks.session.create.before, on every sign-in (after Google's current email
 * has been copied to the user):
 * - Refuses a session for a user whose email is no longer on the allowlist.
 * - Rebinds a returning account whose email now belongs to another member (for
 *   example after the two USER_EMAIL_* values were swapped): otherwise its stale
 *   configKey would fail the per-request check and loop back to the login page. Its
 *   old sessions are revoked first, and an old row still holding the right key is
 *   removed, as in assignConfigKey. A binding that already matches is left alone.
 */
export async function rejectOrRebindSessionUser(session: { userId: string }) {
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, email: true, configKey: true },
  });
  const allowedKey = findAllowedUserKey(user?.email);
  if (!user || !allowedKey) return false;
  if (user.configKey === allowedKey) return;

  await prisma.$transaction([
    prisma.session.deleteMany({ where: { userId: user.id } }),
    prisma.user.deleteMany({ where: { configKey: allowedKey, id: { not: user.id } } }),
    prisma.user.update({ where: { id: user.id }, data: { configKey: allowedKey } }),
  ]);
}
