"use client";

import { useEffect, useSyncExternalStore } from "react";
import { listHref } from "@/modules/transactions/list-query";

// Where "all transactions" was last, with its tab, filters and length, so going back to it
// from a transaction doesn't start over. Kept per browser tab, through reloads, until the
// sign-in screen. A browser that blocks storage goes back to the default list.
const KEY = "transactions-list";

export function useRememberList(href: string) {
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, href);
    } catch {}
  }, [href]);
}

export function latestListHref(): string {
  try {
    return sessionStorage.getItem(KEY) ?? listHref({});
  } catch {
    return listHref({});
  }
}

/** For the sign-in screen: the next to sign in may be the other member. */
export function useForgetList() {
  useEffect(() => {
    try {
      sessionStorage.removeItem(KEY);
    } catch {}
  }, []);
}

// The list is never on screen with a link back to it, so the address can only have changed
// while the link's page was away. Next.js keeps such a page alive, and subscribes again when
// the user returns to it.
function checkOnReturn(check: () => void) {
  check();
  return () => {};
}

export function useLatestListHref(): string {
  return useSyncExternalStore(checkOnReturn, latestListHref, () => listHref({}));
}
