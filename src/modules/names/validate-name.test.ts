import { describe, expect, it } from "vitest";
import { nameLength, validateName } from "./validate-name";

describe("validateName", () => {
  it("cleans the name and gives its normalized form", () => {
    expect(validateName("  Visa   כאל ", 40)).toEqual({
      ok: true,
      name: "Visa כאל",
      normalizedName: "visa כאל",
    });
  });

  it.each([undefined, null, 42, "", "   ", " \t"])("requires a name (%j)", (input) => {
    expect(validateName(input, 40)).toEqual({ ok: false, error: "required" });
  });

  it("allows exactly the limit, after cleaning, and not one more", () => {
    expect(validateName(` ${"א".repeat(20)} `, 20)).toMatchObject({ ok: true });
    expect(validateName("א".repeat(21), 20)).toEqual({ ok: false, error: "tooLong" });
  });

  it("counts an emoji as one character, as the database does", () => {
    expect(nameLength("💳")).toBe(1);
    expect(validateName(`${"א".repeat(39)}💳`, 40)).toMatchObject({ ok: true });
  });
});
