// Category and payment method names (spec 6.2, 7.2), as in OurBasket.

/**
 * The name as stored and shown: Unicode-normalized (NFC), trimmed, and with every run
 * of whitespace (including non-breaking spaces and tabs) collapsed to one space.
 */
export function cleanName(name: string): string {
  return name.normalize("NFC").trim().replace(/\s+/gu, " ");
}

/**
 * The key that decides whether two names are the same: the clean name, lower-cased.
 * Hebrew has no case, so this only folds English letters ("Visa  Card" = "visa card").
 */
export function normalizeName(name: string): string {
  return cleanName(name).toLowerCase();
}
