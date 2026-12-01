import { appConfig, type TransactionType } from "@/config/app.config";
import { cleanName, normalizeName } from "@/lib/names";
import messages from "../../../messages/he.json";

const TYPES: readonly TransactionType[] = ["EXPENSE", "INCOME"];

/**
 * The default categories from app.config.ts (spec 6.1), with their Hebrew names: the
 * expenses, then the incomes, each type in its own order.
 */
export function defaultCategoryRows() {
  const names: Record<TransactionType, Record<string, string>> = messages.categories;
  return TYPES.flatMap((type) =>
    appConfig.defaultCategories[type].map((key, index) => {
      const name = cleanName(names[type][key] ?? "");
      if (!name) throw new Error(`No Hebrew name for ${type} category "${key}"`);
      return { type, name, normalizedName: normalizeName(name), sortOrder: index };
    }),
  );
}
