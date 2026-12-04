"use client";

import { useEffect } from "react";
import { listHref } from "@/modules/transactions/list-query";

// Where "all transactions" was last, with its tab, filters and length, so going back to it
// from a transaction doesn't start over. In memory only: after a reload it's the default.
let latest = listHref({});

export function useRememberList(href: string) {
  useEffect(() => {
    latest = href;
  }, [href]);
}

export function latestListHref(): string {
  return latest;
}
