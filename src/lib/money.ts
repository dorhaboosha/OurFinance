import { appConfig } from "@/config/app.config";

// Amounts (spec 4.4): whole agorot everywhere, never a floating-point number of shekels.

// Invisible direction marks: an isolated right-to-left run holding an isolated
// left-to-right number. The minus or plus stays on the number's left and the ₪ after it,
// whatever the text around.
const RTL_ISOLATE = "⁧";
const LTR_ISOLATE = "⁦";
const END_ISOLATE = "⁩";
const NO_BREAK_SPACE = " ";

/**
 * Agorot from what was typed: digits, and optionally a point with one or two digits
 * after it ("350", "350.5", "350.50"). Anything else is null: never rounded or guessed.
 */
export function parseAmount(typed: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(typed.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** An amount as the form shows it for editing: "350" or "350.50". */
export function amountToInput(agorot: number): string {
  const rest = agorot % 100;
  const shekels = String((agorot - rest) / 100);
  return rest === 0 ? shekels : `${shekels}.${String(rest).padStart(2, "0")}`;
}

/**
 * An amount as shown: "1,200 ₪", or with agorot "1,200.50 ₪". Incomes in a list get a
 * plus sign (spec 12.3).
 */
export function formatMoney(agorot: number, { plus = false }: { plus?: boolean } = {}): string {
  const digits = agorot % 100 === 0 ? 0 : 2;
  const number = new Intl.NumberFormat(appConfig.intlLocale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Math.abs(agorot) / 100);
  const sign = agorot < 0 ? "-" : plus && agorot > 0 ? "+" : "";
  return `${RTL_ISOLATE}${LTR_ISOLATE}${sign}${number}${END_ISOLATE}${NO_BREAK_SPACE}₪${END_ISOLATE}`;
}
