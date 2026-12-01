import { describe, expect, it } from "vitest";
import messages from "../../messages/he.json";
import { appConfig, getUserConfig } from "./app.config";
import { contrastRatio } from "./contrast";

const WHITE = "#ffffff";

describe("users", () => {
  it("are Dor and Maayan, with keys that work in env var names", () => {
    expect(appConfig.users.map((user) => user.key)).toEqual(["dor", "maayan"]);
    for (const user of appConfig.users) expect(user.key).toMatch(/^[a-z]+$/);
  });

  it("have different default names, within the display name limit", () => {
    const names = appConfig.users.map((user) => user.displayName);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) {
      expect(name.length).toBeLessThanOrEqual(appConfig.limits.displayNameMaxLength);
    }
  });

  it("are found by key", () => {
    expect(getUserConfig("maayan")?.displayName).toBe("מעיין");
    expect(getUserConfig("nobody")).toBeUndefined();
  });
});

describe("theme color", () => {
  it("is the dark amber from the spec", () => {
    expect(appConfig.themeColor).toBe("#b45309");
  });

  it("is readable with white text (4.5:1), also when hovered", () => {
    expect(contrastRatio(appConfig.themeColor, WHITE)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(appConfig.themeHoverColor, WHITE)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("default categories", () => {
  const names: Record<string, Record<string, string>> = messages.categories;

  it("are the ones from the spec, in its order", () => {
    const hebrew = (type: "EXPENSE" | "INCOME") =>
      appConfig.defaultCategories[type].map((key) => names[type][key]);
    expect(hebrew("EXPENSE")).toEqual([
      "שכר דירה",
      "חשמל",
      "מים",
      "גז",
      "סופר",
      "קניות לבית",
      "אוטובוס",
      "מסעדות ובילויים",
      "מנויים",
      "בגדים",
      "שונות",
    ]);
    expect(hebrew("INCOME")).toEqual(["משכורת", "בייביסיטר", "מתנות", "החזרים", "שונות"]);
  });

  it.each(["EXPENSE", "INCOME"] as const)(
    "%s has unique keys, and every name is within the limit",
    (type) => {
      const keys = appConfig.defaultCategories[type];
      expect(new Set(keys).size).toBe(keys.length);
      expect(Object.keys(names[type]).sort()).toEqual([...keys].sort());
      for (const name of Object.values(names[type])) {
        expect(name.trim()).toBe(name);
        expect(name.length).toBeGreaterThan(0);
        expect(name.length).toBeLessThanOrEqual(appConfig.limits.categoryNameMaxLength);
      }
    },
  );
});

describe("limits", () => {
  it("match the spec", () => {
    expect(appConfig.limits).toEqual({
      amountMinAgorot: 1,
      amountMaxAgorot: 100_000_000,
      minTransactionDate: "2020-01-01",
      descriptionMaxLength: 200,
      categoryNameMaxLength: 40,
      paymentMethodNameMaxLength: 40,
      displayNameMaxLength: 20,
    });
  });
});
