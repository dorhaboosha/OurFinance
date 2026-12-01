import { describe, expect, it } from "vitest";
import { cleanName, normalizeName } from "./names";

describe("cleanName", () => {
  it("trims and collapses every kind of whitespace", () => {
    expect(cleanName("  מסעדות   ו\tבילויים  ")).toBe("מסעדות ו בילויים");
  });

  it("normalizes Unicode to NFC", () => {
    expect(cleanName("é")).toBe("é");
  });

  it("keeps the case", () => {
    expect(cleanName("Visa")).toBe("Visa");
  });
});

describe("normalizeName", () => {
  it("lower-cases English letters and leaves Hebrew as is", () => {
    expect(normalizeName("  Visa  כאל ")).toBe("visa כאל");
  });

  it("makes names that differ only in spaces or case equal", () => {
    expect(normalizeName("Bank  Transfer")).toBe(normalizeName("bank transfer"));
  });
});
