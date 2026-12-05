"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/modules/auth/current-user";
import { markRead } from "@/modules/notifications/notifications";

/** More than the bell could have shown: it shows 30 days of them. */
const MAX_IDS = 1000;

/**
 * The bell showed these notifications: they're read (spec 14.3). Only the signed-in
 * member's own. The page then shows the new unread count.
 */
export async function markNotificationsReadAction(ids: unknown): Promise<void> {
  const user = await requireUser();
  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > MAX_IDS ||
    !ids.every((id) => typeof id === "string" && id.length > 0 && id.length <= 64)
  ) {
    return;
  }
  await markRead(user.key, ids as string[]);
  refresh();
}
