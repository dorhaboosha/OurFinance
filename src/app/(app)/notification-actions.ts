"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/modules/auth/current-user";
import { markRead } from "@/modules/notifications/notifications";
import { MARK_READ_MAX_IDS } from "@/modules/notifications/types";

/**
 * The bell showed these notifications: they're read (spec 14.3). Only the signed-in
 * member's own. The page then shows the new unread count.
 */
export async function markNotificationsReadAction(ids: unknown): Promise<void> {
  const user = await requireUser();
  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > MARK_READ_MAX_IDS ||
    !ids.every((id) => typeof id === "string" && id.length > 0 && id.length <= 64)
  ) {
    return;
  }
  await markRead(user.key, ids as string[]);
  refresh();
}
