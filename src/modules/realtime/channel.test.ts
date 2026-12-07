import { describe, expect, it } from "vitest";
import { newRevision, revisionOf } from "./channel";

describe("revisionOf", () => {
  it("reads a valid revision and refuses anything else", () => {
    expect(revisionOf({ revision: 7 })).toBe(7);
    expect(revisionOf({ revision: 0 })).toBe(0);
    for (const payload of [null, {}, { revision: -1 }, { revision: 1.5 }, { revision: "7" }]) {
      expect(revisionOf(payload)).toBeNull();
    }
  });
});

describe("newRevision", () => {
  it("takes an event about a change the screen hasn't seen", () => {
    expect(newRevision({ revision: 8 }, 7)).toBe(8);
    expect(newRevision({ revision: 12 }, 7)).toBe(12);
  });

  it("ignores a duplicate, the member's own change, or an older event (spec 15.1)", () => {
    expect(newRevision({ revision: 7 }, 7)).toBeNull();
    expect(newRevision({ revision: 6 }, 7)).toBeNull();
    expect(newRevision({ revision: "9" }, 7)).toBeNull();
  });
});
