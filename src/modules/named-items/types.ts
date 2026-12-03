// What categories (spec 6) and payment methods (spec 7) share: a name that can be
// changed, turned off and back on, never deleted.

/** An item as the settings screen and the forms need it. */
export type NamedItem = {
  id: string;
  name: string;
  isActive: boolean;
  /** For optimistic locking: a change must send the version it loaded. */
  version: number;
};

export type NamedItemFailureReason =
  /** Another item in the same list already has this name, after normalizing. */
  | "nameTaken"
  /** An inactive item has this name: offer to turn it back on (spec 6.2). */
  | "inactiveNameTaken"
  /** A rename to an inactive item's name: refused, with nothing to turn back on. */
  | "renameToInactiveName"
  /** Not there, or not this user's (a payment method). */
  | "notFound"
  /** Changed by someone else since it was loaded. */
  | "stale"
  /** The last active item in its list can't be turned off (spec 6.2, 7.2). */
  | "lastActive";

export type NamedItemFailure =
  | { ok: false; reason: Exclude<NamedItemFailureReason, "inactiveNameTaken"> }
  | { ok: false; reason: "inactiveNameTaken"; item: NamedItem };

export type NamedItemResult = { ok: true; item: NamedItem } | NamedItemFailure;

export const NAMED_ITEM_SELECT = { id: true, name: true, isActive: true, version: true } as const;
