import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getUserConfig } from "@/config/app.config";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveDisplayName } from "@/modules/members/members";
import { findAllowedUserKey } from "./allowlist";

/**
 * The signed-in member, as pages, actions and components need it (spec 3.2): the key
 * every business table uses, and the current display name. No email, tokens or other
 * Google data.
 */
export type CurrentUser = {
  key: string;
  displayName: string;
};

/**
 * The signed-in member, or null. Validates the session cookie against the database, and
 * checks the allowlist on every request: a user whose email was removed from the
 * environment is signed out at once, not only at their next sign-in.
 * Wrapped in React's cache(): the layout and the page share one lookup per request.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const { email, configKey } = session.user;
  const allowedKey = findAllowedUserKey(email);
  // The email must still be allowed, and still belong to the same user.
  if (!allowedKey || allowedKey !== configKey) return null;
  const config = getUserConfig(allowedKey);
  if (!config) return null;

  const member = await prisma.member.findUnique({
    where: { key: allowedKey },
    select: { displayName: true },
  });
  // The seed creates every member; without one, nothing in the app can work.
  if (!member) throw new Error(`No member "${allowedKey}" in the database: run npm run db:seed`);

  return { key: allowedKey, displayName: resolveDisplayName(allowedKey, member.displayName) };
});

/** The server-side authorization check: use it in every protected page, action and route. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
