import type { Page } from "@playwright/test";
import {
  accessibilityViolations,
  addPaymentMethod,
  db,
  expect,
  isActive,
  openDialog,
  smallTouchTargets,
  test,
} from "./fixtures";

// The settings (spec 18): display name, notifications, categories, the user's payment
// methods, inactive items. Sign out is in auth.spec.ts.

function section(page: Page, name: string) {
  return page.getByRole("region", { name });
}

test.beforeEach(async ({ page, signInAs }) => {
  await signInAs("dor");
  await page.goto("/settings");
  await expect(page.locator(".chakra-skeleton")).toHaveCount(0);
});

test.describe("profile", () => {
  test("changing the display name shows it everywhere", async ({ page, signInAs }) => {
    const profile = section(page, "פרופיל");
    const field = profile.getByLabel("שם תצוגה");
    await field.fill("  דורי  ");
    await profile.getByRole("button", { name: "שמירה" }).click();
    await expect(page.getByText("השם נשמר.")).toBeVisible();
    await expect(field).toHaveValue("דורי");

    // Maayan sees it in her navigation.
    await signInAs("maayan");
    await page.goto("/partner");
    await expect(page.getByRole("heading", { level: 1, name: "הסקירה של דורי" })).toBeVisible();
  });

  test("the name must differ from the partner's and fit 20 characters", async ({ page }) => {
    const profile = section(page, "פרופיל");
    const field = profile.getByLabel("שם תצוגה");
    await field.fill("מעיין");
    await profile.getByRole("button", { name: "שמירה" }).click();
    await expect(profile.getByText("בחרו שם שונה מהשם של מעיין.")).toBeVisible();
    await field.fill("א".repeat(21));
    await profile.getByRole("button", { name: "שמירה" }).click();
    await expect(profile.getByText("השם ארוך מדי: עד 20 תווים.")).toBeVisible();
    await field.fill(" ");
    await profile.getByRole("button", { name: "שמירה" }).click();
    await expect(profile.getByText("צריך להזין שם.")).toBeVisible();
    const { rows } = await db.query(`SELECT "displayName" FROM member WHERE key = 'dor'`);
    expect(rows[0].displayName).toBeNull();
  });
});

test("notifications turn off and stay off after a reload @mobile", async ({ page }) => {
  const toggle = section(page, "התראות").getByRole("checkbox", {
    name: "התראות על שינויים בתנועות משותפות",
  });
  await expect(toggle).toBeChecked();
  await expect(async () => {
    await section(page, "התראות")
      .getByText("התראות על שינויים בתנועות משותפות")
      .click({ timeout: 1000 });
    await expect(toggle).not.toBeChecked({ timeout: 2000 });
  }).toPass();
  await expect
    .poll(
      async () =>
        (await db.query(`SELECT "notificationsEnabled" FROM member WHERE key = 'dor'`)).rows[0]
          .notificationsEnabled,
    )
    .toBe(false);
  await page.reload();
  await expect(toggle).not.toBeChecked();
  // Maayan's are still on.
  const { rows } = await db.query(`SELECT "notificationsEnabled" FROM member WHERE key = 'maayan'`);
  expect(rows[0].notificationsEnabled).toBe(true);
});

test.describe("categories", () => {
  test("add, rename, turn off and back on @mobile", async ({ page }) => {
    const expenses = section(page, "קטגוריות הוצאה");
    let dialog = await openDialog(
      page,
      expenses.getByRole("button", { name: "הוספת קטגוריית הוצאה" }),
    );
    await expect(dialog.getByRole("heading", { name: "קטגוריית הוצאה חדשה" })).toBeVisible();
    expect(await accessibilityViolations(page)).toEqual([]);
    if (test.info().project.name === "mobile") expect(await smallTouchTargets(page)).toEqual([]);
    await dialog.getByLabel("שם הקטגוריה").fill("חיות מחמד");
    await dialog.getByRole("button", { name: "שמירה" }).click();
    await expect(dialog).toBeHidden();
    await expect(expenses.getByRole("listitem").last()).toHaveText("חיות מחמד");

    dialog = await openDialog(
      page,
      expenses.getByRole("button", { name: "שינוי השם של חיות מחמד" }),
    );
    await expect(dialog.getByLabel("שם הקטגוריה")).toHaveValue("חיות מחמד");
    await dialog.getByLabel("שם הקטגוריה").fill("וטרינר");
    await dialog.getByRole("button", { name: "שמירה" }).click();
    await expect(dialog).toBeHidden();
    await expect(expenses.getByText("וטרינר")).toBeVisible();

    await expenses.getByRole("button", { name: "כיבוי של וטרינר" }).click();
    await expect(page.getByText(/הקטגוריה כובתה/)).toBeVisible();
    await expect(expenses.getByText("וטרינר")).toHaveCount(0);
    const inactive = section(page, "פריטים לא פעילים");
    await expect(inactive.getByText("וטרינר")).toBeVisible();
    expect(await isActive("category", "וטרינר")).toEqual([false]);

    await inactive.getByRole("button", { name: "הפעלה מחדש של וטרינר" }).click();
    await expect(page.getByText("וטרינר פעיל שוב.")).toBeVisible();
    await expect(expenses.getByText("וטרינר")).toBeVisible();
    await expect(inactive.getByText("אין פריטים לא פעילים.")).toBeVisible();
  });

  test("a name already in the list is refused", async ({ page }) => {
    const incomes = section(page, "קטגוריות הכנסה");
    const dialog = await openDialog(
      page,
      incomes.getByRole("button", { name: "הוספת קטגוריית הכנסה" }),
    );
    await dialog.getByLabel("שם הקטגוריה").fill(" משכורת ");
    await dialog.getByRole("button", { name: "שמירה" }).click();
    await expect(dialog.getByText("כבר יש קטגוריה בשם הזה.")).toBeVisible();
  });

  test("a new category with an inactive one's name offers to turn it back on", async ({ page }) => {
    await db.query(`UPDATE category SET "isActive" = false, version = 2 WHERE name = 'גז'`);
    await page.reload();
    const expenses = section(page, "קטגוריות הוצאה");
    const dialog = await openDialog(
      page,
      expenses.getByRole("button", { name: "הוספת קטגוריית הוצאה" }),
    );
    await dialog.getByLabel("שם הקטגוריה").fill("גז");
    await dialog.getByRole("button", { name: "שמירה" }).click();
    await expect(dialog.getByText(/יש קטגוריה לא פעילה בשם הזה/)).toBeVisible();
    await dialog.getByRole("button", { name: "הפעלה מחדש" }).click();
    await expect(dialog).toBeHidden();
    await expect(expenses.getByText("גז")).toBeVisible();
    expect(await isActive("category", "גז")).toEqual([true]);
  });

  test("the last active category of a type can't be turned off", async ({ page }) => {
    await db.query(
      `UPDATE category SET "isActive" = false WHERE type = 'INCOME' AND name <> 'משכורת'`,
    );
    await page.reload();
    const incomes = section(page, "קטגוריות הכנסה");
    await incomes.getByRole("button", { name: "כיבוי של משכורת" }).click();
    await expect(page.getByText(/אי אפשר לכבות את הקטגוריה הפעילה האחרונה/)).toBeVisible();
    await expect(incomes.getByText("משכורת")).toBeVisible();
    expect(await isActive("category", "משכורת")).toEqual([true]);
  });

  test("a category changed meanwhile is not overwritten", async ({ page }) => {
    const expenses = section(page, "קטגוריות הוצאה");
    const dialog = await openDialog(
      page,
      expenses.getByRole("button", { name: "שינוי השם של מים" }),
    );
    // Maayan renames it while the form is open.
    await db.query(
      `UPDATE category SET name = 'מים וביוב', "normalizedName" = 'מים וביוב', version = version + 1 WHERE name = 'מים'`,
    );
    await dialog.getByLabel("שם הקטגוריה").fill("מי שתייה");
    await dialog.getByRole("button", { name: "שמירה" }).click();
    await expect(dialog.getByText(/הקטגוריה השתנתה בינתיים/)).toBeVisible();
    const { rows } = await db.query(
      `SELECT name FROM category WHERE name LIKE 'מ%' AND type = 'EXPENSE' ORDER BY name`,
    );
    expect(rows.map((row) => row.name)).toContain("מים וביוב");
    expect(rows.map((row) => row.name)).not.toContain("מי שתייה");
  });
});

test.describe("payment methods", () => {
  test("each user sees and manages only their own @mobile", async ({ page }) => {
    await addPaymentMethod("maayan", "הכרטיס של מעיין");
    await page.reload();
    const methods = section(page, "אמצעי התשלום שלי");
    await expect(methods.getByText("עוד אין לך אמצעי תשלום. הוסיפו את הראשון.")).toBeVisible();
    await expect(page.getByText("הכרטיס של מעיין")).toHaveCount(0);

    const dialog = await openDialog(
      page,
      methods.getByRole("button", { name: "הוספת אמצעי תשלום" }),
    );
    await dialog.getByLabel("שם אמצעי התשלום").fill("ויזה");
    await dialog.getByRole("button", { name: "שמירה" }).click();
    await expect(dialog).toBeHidden();
    await expect(methods.getByText("ויזה")).toBeVisible();
    const { rows } = await db.query(`SELECT "memberKey" FROM payment_method WHERE name = 'ויזה'`);
    expect(rows).toEqual([{ memberKey: "dor" }]);
  });

  test("the last active one can't be turned off", async ({ page }) => {
    await addPaymentMethod("dor", "ויזה");
    await addPaymentMethod("dor", "מזומן");
    await page.reload();
    const methods = section(page, "אמצעי התשלום שלי");
    await methods.getByRole("button", { name: "כיבוי של ויזה" }).click();
    await expect(page.getByText(/אמצעי התשלום כובה/)).toBeVisible();
    await methods.getByRole("button", { name: "כיבוי של מזומן" }).click();
    await expect(page.getByText(/אי אפשר לכבות את אמצעי התשלום הפעיל האחרון שלך/)).toBeVisible();
    expect(await isActive("payment_method", "מזומן")).toEqual([true]);
    await expect(section(page, "פריטים לא פעילים").getByText("ויזה")).toBeVisible();
  });
});
