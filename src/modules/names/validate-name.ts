import { z } from "zod";
import { cleanName, normalizeName } from "@/lib/names";

// Names that users type: categories, payment methods (spec 6.2, 7.2) and display names
// (spec 3.5). The same check runs in the form and on the server. Errors are codes; the
// UI shows messages.nameErrors.<code>.

export type NameErrorCode = "required" | "tooLong";

export type NameValidation =
  { ok: true; name: string; normalizedName: string } | { ok: false; error: NameErrorCode };

/** The length the database checks: char_length counts code points, not UTF-16 units. */
export function nameLength(name: string): number {
  return [...name].length;
}

function nameSchema(maxLength: number) {
  return z
    .string({ error: "required" })
    .transform(cleanName)
    .refine((name) => name.length > 0, { error: "required" })
    .refine((name) => nameLength(name) <= maxLength, { error: "tooLong", abort: true });
}

/** Cleans a typed name (trim, collapse spaces, NFC) and checks it. */
export function validateName(input: unknown, maxLength: number): NameValidation {
  const result = nameSchema(maxLength).safeParse(input);
  if (!result.success) {
    const code = result.error.issues[0]?.message;
    return { ok: false, error: code === "tooLong" ? "tooLong" : "required" };
  }
  return { ok: true, name: result.data, normalizedName: normalizeName(result.data) };
}
