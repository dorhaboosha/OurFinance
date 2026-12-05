import type { TransactionChanges, TransactionSnapshot } from "@/modules/transactions/history";

// A notification as the bell shows it (spec 14). Also read in the browser.

export type NotificationAction = "CREATE" | "UPDATE" | "DELETE" | "SHARE" | "UNSHARE";

/**
 * What a notification keeps (Notification.snapshot): the transaction as it was at that
 * moment (after an edit, before it was made personal), and an edit's changes. So it
 * shows the same after the transaction is deleted or made personal (spec 14.2).
 */
export type NotificationContent = {
  transaction: TransactionSnapshot;
  changes: TransactionChanges | null;
};

/**
 * Whether the transaction can be opened (whoever the notification is for may see it),
 * or why not (spec 14.3).
 */
export type NotificationStatus = "open" | "deleted" | "noLongerShared";

export type NotificationItem = NotificationContent & {
  id: string;
  action: NotificationAction;
  actorKey: string;
  /** ISO time. */
  createdAt: string;
  unread: boolean;
  transactionId: string;
  status: NotificationStatus;
};

/** The most ids one call may mark read; the bell marks more in parts. */
export const MARK_READ_MAX_IDS = 1000;

export type NotificationList = {
  /** The newest first. */
  items: NotificationItem[];
  /** Every member's current name (spec 3.5), by key. */
  names: Record<string, string>;
};
