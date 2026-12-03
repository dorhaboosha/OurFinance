import type { TransactionType } from "@/config/app.config";
import type { LocalDate } from "@/lib/dates";
import type { MemberView } from "@/modules/members/members";

export type { TransactionType };
export type TransactionScope = "PERSONAL" | "SHARED";

/** A transaction as the screens show it. Members are keys; names come from the member list. */
export type TransactionView = {
  id: string;
  type: TransactionType;
  amountAgorot: number;
  date: LocalDate;
  category: { id: string; name: string; isActive: boolean };
  scope: TransactionScope;
  /** Who paid (an expense) or received (an income). */
  paidByKey: string;
  paymentMethod: { id: string; name: string; isActive: boolean };
  description: string | null;
  createdByKey: string;
  createdAt: Date;
  /** For optimistic locking: a change must send the version it loaded (spec 5.5). */
  version: number;
};

export type CategoryOption = { id: string; name: string; type: TransactionType; isActive: boolean };
export type PaymentMethodOption = {
  id: string;
  name: string;
  memberKey: string;
  isActive: boolean;
};

/** What the form offers: active categories and payment methods, and the members. */
export type FormOptions = {
  /** The signed-in member. */
  userKey: string;
  members: MemberView[];
  categories: CategoryOption[];
  paymentMethods: PaymentMethodOption[];
};
