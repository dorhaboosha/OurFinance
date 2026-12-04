import { describe, expect, it } from "vitest";
import { amountToInput, formatMoney, parseAmount } from "./money";

/** Without the invisible direction marks, and with a plain space. */
const visible = (text: string) => text.replace(/[⁦-⁩]/g, "").replace(" ", " ");

describe("parseAmount", () => {
  it.each([
    ["350", 35_000],
    ["350.5", 35_050],
    ["350.50", 35_050],
    ["0.01", 1],
    [" 12 ", 1_200],
    // Would be 1.15 * 100 = 114.99999999999999 with floating-point shekels.
    ["1.15", 115],
    ["1000000", 100_000_000],
  ])("reads %j", (typed, agorot) => {
    expect(parseAmount(typed)).toBe(agorot);
  });

  it.each(["", "1,200", "350.505", "1.2.3", "-5", "+5", "5₪", "1e3", ".5", "5.", "abc", "٣"])(
    "refuses %j",
    (typed) => {
      expect(parseAmount(typed)).toBeNull();
    },
  );
});

describe("amountToInput", () => {
  it.each([
    [35_000, "350"],
    [35_050, "350.50"],
    [1, "0.01"],
  ])("writes %j, and reads back the same", (agorot, text) => {
    expect(amountToInput(agorot)).toBe(text);
    expect(parseAmount(text)).toBe(agorot);
  });
});

describe("formatMoney", () => {
  it.each([
    [120_000, "1,200 ₪"],
    [120_050, "1,200.50 ₪"],
    [0, "0 ₪"],
    [-700_000, "-7,000 ₪"],
    [100_000_000, "1,000,000 ₪"],
  ])("shows %j", (agorot, text) => {
    expect(visible(formatMoney(agorot))).toBe(text);
  });

  it("adds a plus when asked, and keeps the sign with the number", () => {
    expect(visible(formatMoney(20_000, { plus: true }))).toBe("+200 ₪");
    expect(formatMoney(-100)).toBe("⁧⁦-1⁩ ₪⁩");
  });
});
