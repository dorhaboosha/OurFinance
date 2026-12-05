import "server-only";
import type { AuditAction, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { listMembers } from "@/modules/members/members";
import { visibleTo } from "@/modules/transactions/visibility";
import type {
  NotificationContent,
  NotificationItem,
  NotificationList,
  NotificationStatus,
} from "./types";

// Notifications (spec 14): a change to a shared transaction tells the other member. Each
// is added in the database transaction of the change it tells about, so a saved change
// always has its notification. Never deleted; the bell shows the last SHOWN_DAYS.

/** How far back the bell goes (spec 14.4), and what the unread count counts. */
export const SHOWN_DAYS = 30;

const DAY = 24 * 60 * 60 * 1000;

const since = (now: Date) => new Date(now.getTime() - SHOWN_DAYS * DAY);

/**
 * Within the transaction that made the change: tells the other member, unless they turned
 * notifications off (then none is made at all, spec 14.5). Never the member who made it.
 */
export async function notifyPartner(
  tx: Prisma.TransactionClient,
  change: {
    transactionId: string;
    actorKey: string;
    action: AuditAction;
    content: NotificationContent;
  },
): Promise<void> {
  const recipients = await tx.member.findMany({
    where: { key: { not: change.actorKey }, notificationsEnabled: true },
    select: { key: true },
  });
  if (recipients.length === 0) return;
  await tx.notification.createMany({
    data: recipients.map(({ key }) => ({
      recipientKey: key,
      actorKey: change.actorKey,
      transactionId: change.transactionId,
      action: change.action,
      snapshot: change.content as unknown as Prisma.InputJsonValue,
    })),
  });
}

/** How many of the member's notifications from the last SHOWN_DAYS aren't read yet. */
export function countUnread(userKey: string, now = new Date()): Promise<number> {
  return prisma.notification.count({
    where: { recipientKey: userKey, readAt: null, createdAt: { gte: since(now) } },
  });
}

/**
 * The member's notifications from the last SHOWN_DAYS, the newest first, each with
 * whether its transaction can still be opened.
 */
export async function listNotifications(
  userKey: string,
  now = new Date(),
): Promise<NotificationList> {
  const [rows, members] = await Promise.all([
    prisma.notification.findMany({
      where: { recipientKey: userKey, createdAt: { gte: since(now) } },
      select: {
        id: true,
        action: true,
        actorKey: true,
        transactionId: true,
        snapshot: true,
        readAt: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
    listMembers(),
  ]);
  const status = await statusOf(userKey, [...new Set(rows.map((row) => row.transactionId))]);
  const items = rows.map(({ snapshot, readAt, createdAt, ...row }): NotificationItem => ({
    ...row,
    // Written only by notifyPartner, above.
    ...(snapshot as unknown as NotificationContent),
    createdAt: createdAt.toISOString(),
    unread: readAt === null,
    status: status.get(row.transactionId) ?? "deleted",
  }));
  return { items, names: Object.fromEntries(members.map((m) => [m.key, m.displayName])) };
}

/**
 * Open if the member may see it. If not, it was shared when the member was told about it:
 * still shared means it was deleted; personal means the other member made it personal
 * (and maybe deleted it since: that is already their own business, as in whyGone).
 * Both reads see the same moment, so a change in between can't mix them.
 */
async function statusOf(userKey: string, ids: string[]): Promise<Map<string, NotificationStatus>> {
  const [rows, visibleRows] = await prisma.$transaction(
    [
      prisma.transaction.findMany({
        where: { id: { in: ids } },
        select: { id: true, scope: true },
      }),
      prisma.transaction.findMany({
        where: { id: { in: ids }, ...visibleTo(userKey) },
        select: { id: true },
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  const visible = new Set(visibleRows.map((row) => row.id));
  return new Map(
    rows.map((row) => [
      row.id,
      visible.has(row.id) ? "open" : row.scope === "SHARED" ? "deleted" : "noLongerShared",
    ]),
  );
}

/**
 * The bell was opened: these notifications, the ones it showed, are read (spec 14.3).
 * Only the member's own; one that came in since stays new.
 */
export async function markRead(userKey: string, ids: string[]): Promise<void> {
  await prisma.notification.updateMany({
    where: { id: { in: ids }, recipientKey: userKey, readAt: null },
    data: { readAt: new Date() },
  });
}
