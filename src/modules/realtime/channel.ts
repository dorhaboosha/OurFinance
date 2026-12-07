// Real-time updates (spec 15): names shared by the server and the browser.

/** The one private channel both members listen on ("private-" makes Pusher ask for auth). */
export const REALTIME_CHANNEL = "private-ourfinance";

/** Sent after every saved change. Carries only the new revision, never data (spec 15.1). */
export const DATA_CHANGED_EVENT = "data-changed";

/** Where the browser asks the server for permission to listen (spec 15.1, 22). */
export const REALTIME_AUTH_ENDPOINT = "/api/pusher/auth";

export type DataChangedPayload = { revision: number };

/** A revision from an event, or null if the event doesn't carry a valid one. */
export function revisionOf(payload: unknown): number | null {
  const revision = (payload as { revision?: unknown } | null)?.revision;
  return Number.isSafeInteger(revision) && (revision as number) >= 0 ? (revision as number) : null;
}

/**
 * The revision of an event that tells of a change not yet seen, or null for one to ignore:
 * invalid, a duplicate, the member's own change, or older than the screen (spec 15.1).
 */
export function newRevision(payload: unknown, known: number): number | null {
  const revision = revisionOf(payload);
  return revision !== null && revision > known ? revision : null;
}
