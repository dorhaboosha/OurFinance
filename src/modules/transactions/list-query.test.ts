import { describe, expect, it } from "vitest";
import {
  inTab,
  isFiltered,
  listHref,
  parseListQuery,
  parsePosition,
  positionOf,
  withoutFilters,
} from "./list-query";

// The address of "all transactions" (spec 12.6).

const defaults = {
  tab: "mine",
  sort: "date-desc",
  type: "",
  scope: "",
  category: "",
  method: "",
  from: "",
  to: "",
  q: "",
  until: "",
};

const position = {
  date: "2026-11-01",
  amountAgorot: 35_000,
  createdAt: new Date("2026-11-01T10:20:30.456Z"),
  id: "0b8f6c1e-1111-4222-8333-444455556666",
};

describe("parseListQuery", () => {
  it("is the member's own transactions, newest first, when the address says nothing", () => {
    expect(parseListQuery({})).toEqual(defaults);
    expect(listHref({})).toBe("/transactions");
  });

  it("ignores whatever isn't valid", () => {
    expect(
      parseListQuery({
        tab: "partner",
        sort: "name",
        type: "OTHER",
        scope: ["SHARED", "PERSONAL"],
        category: "a b",
        method: "x".repeat(65),
        from: "2026-02-30",
        to: "0000-01-01",
        until: "2026-11-01",
        unknown: "1",
      }),
    ).toEqual(defaults);
  });

  it("cleans the searched text, and a range given backwards", () => {
    expect(parseListQuery({ q: "  קניות\0 ", from: "2026-12-31", to: "2026-12-01" })).toMatchObject(
      { q: "קניות", from: "2026-12-01", to: "2026-12-31" },
    );
    expect(parseListQuery({ q: "x".repeat(500) }).q).toHaveLength(200);
  });

  it("has no scope in the shared tab", () => {
    expect(parseListQuery({ tab: "shared", scope: "PERSONAL" }).scope).toBe("");
  });

  it("reads back what listHref wrote", () => {
    const query = parseListQuery({
      tab: "mine",
      sort: "amount-asc",
      type: "EXPENSE",
      scope: "SHARED",
      category: "food",
      method: "card",
      from: "2026-12-01",
      to: "2026-12-31",
      q: "50% & קפה",
      until: positionOf(position),
    });
    const params = new URL(listHref(query), "http://localhost").searchParams;
    expect(parseListQuery(Object.fromEntries(params))).toEqual(query);
  });
});

describe("changing the query", () => {
  const query = parseListQuery({
    tab: "mine",
    sort: "amount-desc",
    scope: "SHARED",
    method: "card",
    q: "קפה",
    until: positionOf(position),
  });

  it("clearing the filters keeps the tab and the sorting", () => {
    expect(isFiltered(query)).toBe(true);
    const cleared = withoutFilters(query);
    expect(cleared).toEqual({ ...defaults, sort: "amount-desc" });
    expect(isFiltered(cleared)).toBe(false);
  });

  it("another tab keeps only the filters that fit it, from the start", () => {
    expect(inTab(query, "shared")).toEqual({
      ...defaults,
      tab: "shared",
      sort: "amount-desc",
      q: "קפה",
    });
  });
});

describe("positions", () => {
  it("are read back as written", () => {
    expect(parsePosition(positionOf(position))).toEqual(position);
  });

  it.each(["", "x", "2026-02-30_1_1_a", "0000-01-01_1_1_a", "2026-11-01_9999999999_1_a"])(
    "rejects %j",
    (value) => {
      expect(parsePosition(value)).toBeNull();
    },
  );
});
