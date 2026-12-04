import type { Locator, Page } from "@playwright/test";
import { localDate } from "../../src/lib/dates";
import { formatMoney } from "../../src/lib/money";
import {
  accessibilityViolations,
  addPaymentMethod,
  addTransaction,
  db,
  expect,
  openDialog,
  smallTouchTargets,
  test,
} from "./fixtures";

// Creating, editing, converting and deleting transactions (spec 3.4, 5, 13.3).

test.beforeEach(async () => {
  await addPaymentMethod("dor", "ויזה של דור");
  await addPaymentMethod("maayan", "ויזה של מעיין");
});

async function openNewForm(page: Page) {
  await page.goto("/");
  return openDialog(page, page.getByRole("button", { name: "הוספת תנועה" }));
}

async function openEditForm(page: Page, id: string) {
  await page.goto(`/transactions/${id}`);
  return openDialog(page, page.getByRole("button", { name: "עריכה" }));
}

/** Chooses one of two side by side: the label is what's tapped, the radio is hidden. */
async function choose(dialog: Locator, group: string, option: string) {
  const radios = dialog.getByRole("radiogroup", { name: group });
  await radios.getByText(option, { exact: true }).click();
  await expect(radios.getByRole("radio", { name: option })).toBeChecked();
}

const save = (dialog: Locator) => dialog.getByRole("button", { name: "שמירה" }).click();

const row = async (id: string) =>
  (await db.query(`SELECT * FROM "transaction" WHERE id = $1`, [id])).rows[0];

/** Holds back the answer to the next save; the returned function lets it through. */
async function holdAnswer(page: Page) {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/*", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const response = await route.fetch();
    await released;
    await route.fulfill({ response });
  });
  return release;
}

test.describe("the form", () => {
  test("adds a personal expense, which shows in the list @mobile", async ({ page, signInAs }) => {
    await signInAs("dor");
    const dialog = await openNewForm(page);
    await expect(dialog.getByLabel("סכום")).toBeFocused();
    await expect(dialog.getByLabel("תאריך")).toHaveValue(localDate());
    await expect(dialog.getByLabel("מי שילם?")).toBeDisabled();
    expect(await accessibilityViolations(page)).toEqual([]);
    if (test.info().project.name === "mobile") expect(await smallTouchTargets(page)).toEqual([]);

    await dialog.getByLabel("סכום").fill("1200.50");
    await dialog.getByLabel("קטגוריה").selectOption("סופר");
    await dialog.getByLabel("אמצעי תשלום").selectOption("ויזה של דור");
    await dialog.getByLabel("תיאור").fill("קניות לשבת");
    await save(dialog);
    await expect(dialog).toBeHidden();
    await expect(page.getByText("ההוצאה נשמרה.")).toBeVisible();

    await page
      .getByRole("navigation", { name: "ניווט ראשי" })
      .getByRole("link", { name: "כל התנועות" })
      .click();
    const item = page.getByRole("listitem").filter({ hasText: "קניות לשבת" });
    await expect(item).toContainText(formatMoney(120_050));
    await expect(item).not.toContainText("משותף");
  });

  test("adds a shared income that the partner received", async ({ page, signInAs }) => {
    await signInAs("dor");
    const dialog = await openNewForm(page);
    await choose(dialog, "סוג", "הכנסה");
    await choose(dialog, "סיווג", "משותף");
    await dialog.getByLabel("סכום").fill("200");
    await dialog.getByLabel("קטגוריה").selectOption("החזרים");
    await dialog.getByLabel("מי קיבל?").selectOption("מעיין");
    // Only hers are offered.
    await expect(dialog.getByLabel("אמצעי תשלום").getByRole("option")).toHaveText([
      "בחרו אמצעי תשלום",
      "ויזה של מעיין",
    ]);
    await dialog.getByLabel("אמצעי תשלום").selectOption("ויזה של מעיין");
    await save(dialog);
    await expect(page.getByText("ההכנסה נשמרה.")).toBeVisible();

    await signInAs("maayan");
    await page.goto("/transactions");
    const item = page.getByRole("listitem").filter({ hasText: "החזרים" });
    await expect(item).toContainText(formatMoney(20_000, { plus: true }));
    await expect(item).toContainText("משותף");
  });

  test("shows what's wrong, next to each field, and keeps what was typed", async ({
    page,
    signInAs,
  }) => {
    await signInAs("dor");
    const dialog = await openNewForm(page);
    await dialog.getByLabel("סכום").fill("1,200");
    await save(dialog);
    await expect(dialog.getByText(/רק ספרות/)).toBeVisible();
    await expect(dialog.getByText("צריך לבחור קטגוריה.")).toBeVisible();
    await expect(dialog.getByText("צריך לבחור אמצעי תשלום.")).toBeVisible();
    await expect(dialog.getByLabel("סכום")).toBeFocused();
    await expect(dialog.getByLabel("סכום")).toHaveValue("1,200");
    expect(await accessibilityViolations(page)).toEqual([]);
    expect((await db.query(`SELECT 1 FROM "transaction"`)).rowCount).toBe(0);
  });

  test("can't be saved when whoever paid has no payment methods", async ({ page, signInAs }) => {
    await db.query(`UPDATE payment_method SET "isActive" = false WHERE "memberKey" = 'maayan'`);
    await signInAs("dor");
    const dialog = await openNewForm(page);
    await choose(dialog, "סיווג", "משותף");
    await dialog.getByLabel("מי שילם?").selectOption("מעיין");
    await expect(dialog.getByText(/אין עדיין אמצעי תשלום פעילים אצל מעיין/)).toBeVisible();
    await expect(dialog.getByRole("button", { name: "שמירה" })).toBeDisabled();
  });

  test("a category turned off meanwhile is refused, and the list updates", async ({
    page,
    signInAs,
  }) => {
    await signInAs("dor");
    const dialog = await openNewForm(page);
    await dialog.getByLabel("סכום").fill("50");
    await dialog.getByLabel("קטגוריה").selectOption("גז");
    await dialog.getByLabel("אמצעי תשלום").selectOption("ויזה של דור");
    await db.query(`UPDATE category SET "isActive" = false WHERE name = 'גז'`);
    await save(dialog);
    await expect(dialog.getByText("הקטגוריה כובתה בינתיים. בחרו קטגוריה אחרת.")).toBeVisible();
    await expect(dialog.getByRole("option", { name: "גז", exact: true })).toHaveCount(0);
    await expect(dialog.getByLabel("קטגוריה")).toHaveValue("");
    await expect(dialog.getByLabel("סכום")).toHaveValue("50");
  });

  test("a save that fails keeps the form open with what was typed", async ({
    page,
    signInAs,
    pageErrors,
  }) => {
    await signInAs("dor");
    const dialog = await openNewForm(page);
    await dialog.getByLabel("סכום").fill("50");
    await dialog.getByLabel("קטגוריה").selectOption("סופר");
    await dialog.getByLabel("אמצעי תשלום").selectOption("ויזה של דור");
    await page.route("**/*", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue(),
    );
    await save(dialog);
    await expect(dialog.getByText(/לא התקבל אישור שהתנועה נשמרה/)).toBeVisible();
    await expect(dialog.getByLabel("סכום")).toHaveValue("50");
    // The browser logs the aborted request itself.
    pageErrors.length = 0;
  });
});

test("a long description is cut to fit the list @mobile", async ({ page, signInAs }) => {
  const id = await addTransaction({ scope: "PERSONAL", paidBy: "dor" });
  await db.query(`UPDATE "transaction" SET description = $2 WHERE id = $1`, [
    id,
    "קניות לשבת ".repeat(15).trim(),
  ]);
  await signInAs("dor");
  await page.goto("/transactions");
  const link = page.getByRole("link", { name: /קניות לשבת/ });
  await expect(link).toBeVisible();
  const sizes = await link.evaluate((element) => ({
    row: element.getBoundingClientRect().width,
    list: element.closest("ul")!.clientWidth,
    page: document.documentElement.scrollWidth,
    screen: document.documentElement.clientWidth,
  }));
  expect(sizes.row).toBe(sizes.list);
  expect(sizes.page).toBe(sizes.screen);
});

test("leaving with the form open closes it", async ({ page, signInAs }) => {
  await addTransaction({ scope: "PERSONAL", paidBy: "dor" });
  await signInAs("dor");
  await page.goto("/transactions");
  await page.getByRole("link", { name: /סופר/ }).click();
  const dialog = await openDialog(page, page.getByRole("button", { name: "עריכה" }));
  await page.goBack();
  await expect(page).toHaveURL(/\/transactions$/);
  await expect(dialog).toBeHidden();
  await page.getByRole("link", { name: /סופר/ }).click();
  await expect(page.getByRole("button", { name: "עריכה" })).toBeVisible();
  await expect(dialog).toBeHidden();
});

test("an answer that arrives after leaving doesn't close a form opened since", async ({
  page,
  signInAs,
}) => {
  const id = await addTransaction({ scope: "PERSONAL", paidBy: "dor" });
  await signInAs("dor");
  await page.goto("/transactions");
  await page.getByRole("link", { name: /סופר/ }).click();
  const edit = page.getByRole("button", { name: "עריכה" });
  const dialog = await openDialog(page, edit);
  await dialog.getByLabel("סכום").fill("400");
  const release = await holdAnswer(page);
  await save(dialog);
  await expect.poll(async () => (await row(id)).version).toBe(2);
  await page.goBack();
  await page.getByRole("link", { name: /סופר/ }).click();
  await openDialog(page, edit);
  await dialog.getByLabel("תיאור").fill("חדש");
  release();
  await expect(page.getByText("ההוצאה נשמרה.")).toBeVisible();
  await expect(dialog.getByLabel("תיאור")).toHaveValue("חדש");
});

test.describe("editing", () => {
  test("a shared transaction the partner paid @mobile", async ({ page, signInAs }) => {
    const id = await addTransaction({ scope: "SHARED", paidBy: "maayan" });
    await signInAs("dor");
    const dialog = await openEditForm(page, id);
    await expect(dialog.getByLabel("סכום")).toHaveValue("350");
    await dialog.getByLabel("סכום").fill("400");
    await save(dialog);
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("main")).toContainText(formatMoney(40_000));
    expect(await accessibilityViolations(page)).toEqual([]);
    if (test.info().project.name === "mobile") expect(await smallTouchTargets(page)).toEqual([]);
  });

  test("keeps a category and a payment method that were turned off", async ({ page, signInAs }) => {
    const id = await addTransaction({ scope: "PERSONAL", paidBy: "dor" });
    await addPaymentMethod("dor", "מזומן");
    await db.query(`UPDATE category SET "isActive" = false WHERE name = 'סופר'`);
    await db.query(`UPDATE payment_method SET "isActive" = false WHERE name = 'ויזה של דור'`);
    await signInAs("dor");
    const dialog = await openEditForm(page, id);
    await expect(dialog.getByRole("option", { name: "סופר (לא פעיל)" })).toHaveCount(1);
    await dialog.getByLabel("תיאור").fill("תיקון");
    await save(dialog);
    await expect(dialog).toBeHidden();
    expect(await row(id)).toMatchObject({ description: "תיקון", version: 2 });
  });

  test("a conflicting edit is refused, loads the latest, and can then be saved", async ({
    page,
    signInAs,
  }) => {
    const id = await addTransaction({ scope: "SHARED", paidBy: "dor" });
    await signInAs("dor");
    const dialog = await openEditForm(page, id);
    await dialog.getByLabel("סכום").fill("400");
    // Maayan saves first.
    await db.query(
      `UPDATE "transaction" SET description = 'של מעיין', "amountAgorot" = 100, version = 2 WHERE id = $1`,
      [id],
    );
    await save(dialog);
    await expect(dialog.getByText(/התנועה השתנתה בינתיים/)).toBeVisible();
    expect(await row(id)).toMatchObject({ amountAgorot: 100, version: 2 });
    await expect(dialog.getByLabel("תיאור")).toHaveValue("של מעיין");
    await expect(dialog.getByLabel("סכום")).toHaveValue("400");
    await save(dialog);
    await expect(dialog).toBeHidden();
    expect(await row(id)).toMatchObject({ amountAgorot: 40_000, description: "של מעיין" });
  });

  test("deleted meanwhile: the form stays, says so, and can't be saved", async ({
    page,
    signInAs,
  }) => {
    const id = await addTransaction({ scope: "SHARED", paidBy: "dor" });
    await signInAs("dor");
    const dialog = await openEditForm(page, id);
    await dialog.getByLabel("סכום").fill("400");
    await db.query(
      `UPDATE "transaction" SET "deletedAt" = now(), "deletedByKey" = 'maayan' WHERE id = $1`,
      [id],
    );
    await save(dialog);
    await expect(dialog.getByText("התנועה כבר לא קיימת.")).toBeVisible();
    await expect(dialog.getByLabel("סכום")).toHaveValue("400");
    await expect(dialog.getByRole("button", { name: "שמירה" })).toBeDisabled();
    await dialog.getByRole("button", { name: "ביטול" }).click();
    await expect(page.getByText("התנועה לא נמצאה.")).toBeVisible();
  });
});

test.describe("personal and shared", () => {
  test("a personal transaction becomes shared", async ({ page, signInAs }) => {
    const id = await addTransaction({ scope: "PERSONAL", paidBy: "dor" });
    await signInAs("dor");
    const dialog = await openEditForm(page, id);
    await choose(dialog, "סיווג", "משותף");
    await save(dialog);
    await expect(dialog).toBeHidden();
    await signInAs("maayan");
    await page.goto(`/transactions/${id}`);
    await expect(page.getByRole("button", { name: "עריכה" })).toBeVisible();
  });

  test("a shared one becomes personal of whoever made it so, with their payment method", async ({
    page,
    signInAs,
  }) => {
    const id = await addTransaction({ scope: "SHARED", paidBy: "dor" });
    await signInAs("maayan");
    const dialog = await openEditForm(page, id);
    await choose(dialog, "סיווג", "אישי");
    await expect(dialog.getByLabel("מי שילם?")).toHaveValue("maayan");
    await expect(dialog.getByLabel("אמצעי תשלום")).toHaveValue("");
    await save(dialog);
    await expect(dialog.getByText("צריך לבחור אמצעי תשלום.")).toBeVisible();
    await dialog.getByLabel("אמצעי תשלום").selectOption("ויזה של מעיין");
    await save(dialog);
    await expect(dialog).toBeHidden();
    expect(await row(id)).toMatchObject({ ownerKey: "maayan", paidByKey: "maayan" });

    await signInAs("dor");
    await page.goto(`/transactions/${id}`);
    await expect(page.getByText("התנועה לא נמצאה.")).toBeVisible();
  });

  test("the partner's personal transaction can't be opened or listed @mobile", async ({
    page,
    signInAs,
  }) => {
    const id = await addTransaction({ scope: "PERSONAL", paidBy: "maayan" });
    await signInAs("dor");
    await page.goto(`/transactions/${id}`);
    await expect(page.getByText("התנועה לא נמצאה.")).toBeVisible();
    await expect(page.getByRole("button", { name: "עריכה" })).toHaveCount(0);
    await page.goto("/transactions");
    await expect(page.getByText("עוד אין תנועות.")).toBeVisible();
  });
});

test.describe("deleting", () => {
  test("asks first, with the focus on cancel @mobile", async ({ page, signInAs }) => {
    const id = await addTransaction({ scope: "SHARED", paidBy: "maayan" });
    await signInAs("dor");
    // Maayan paid, so it's in "shared" and not in "mine".
    await page.goto("/transactions?tab=shared");
    await page.getByRole("link", { name: /סופר/ }).click();
    const button = page.getByRole("button", { name: "מחיקה" });
    let dialog = await openDialog(page, button);
    await expect(dialog.getByRole("button", { name: "ביטול" })).toBeFocused();
    await expect(dialog).toContainText(formatMoney(35_000));
    expect(await accessibilityViolations(page)).toEqual([]);
    if (test.info().project.name === "mobile") expect(await smallTouchTargets(page)).toEqual([]);
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    expect(await row(id)).toMatchObject({ deletedAt: null });

    dialog = await openDialog(page, button);
    await dialog.getByRole("button", { name: "מחיקה" }).click();
    await expect(page.getByText("ההוצאה נמחקה.")).toBeVisible();
    await expect(page).toHaveURL(/\/transactions\?tab=shared$/);
    // The list it came from doesn't show it any more.
    await expect(page.getByText("עוד אין תנועות משותפות.")).toBeVisible();
    expect(await row(id)).toMatchObject({ deletedByKey: "dor" });
  });

  test("leaving before the answer: stays on the page the user went to", async ({
    page,
    signInAs,
  }) => {
    const id = await addTransaction({ scope: "PERSONAL", paidBy: "dor" });
    await signInAs("dor");
    await page.goto("/transactions");
    await page.getByRole("link", { name: /סופר/ }).click();
    const button = page.getByRole("button", { name: "מחיקה" });
    await expect(button).toBeVisible();
    const nav = page.getByRole("navigation", { name: "ניווט ראשי" });
    await nav.getByRole("link", { name: "סקירה משותפת" }).click();
    await expect(page).toHaveURL(/\/shared$/);
    await page.goBack();
    const dialog = await openDialog(page, button);
    const release = await holdAnswer(page);
    await dialog.getByRole("button", { name: "מחיקה" }).click();
    await expect.poll(async () => (await row(id)).deletedByKey).toBe("dor");
    await page.goForward();
    await expect(page).toHaveURL(/\/shared$/);
    release();
    await expect(page.getByText("ההוצאה נמחקה.")).toBeVisible();
    // Time for a wrong navigation to happen.
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL(/\/shared$/);
    // The list, seen before the deletion, doesn't show it any more.
    await nav.getByRole("link", { name: "כל התנועות" }).click();
    await expect(page.getByText("עוד אין תנועות.")).toBeVisible();
  });

  test("leaving to the list before the answer: it disappears from there", async ({
    page,
    signInAs,
  }) => {
    const id = await addTransaction({ scope: "PERSONAL", paidBy: "dor" });
    await signInAs("dor");
    await page.goto("/transactions");
    await page.getByRole("link", { name: /סופר/ }).click();
    const dialog = await openDialog(page, page.getByRole("button", { name: "מחיקה" }));
    const release = await holdAnswer(page);
    await dialog.getByRole("button", { name: "מחיקה" }).click();
    await expect.poll(async () => (await row(id)).deletedByKey).toBe("dor");
    await page.goBack();
    await expect(page).toHaveURL(/\/transactions$/);
    release();
    await expect(page.getByText("עוד אין תנועות.")).toBeVisible();
  });

  test("changed meanwhile: not deleted, and the latest details show", async ({
    page,
    signInAs,
  }) => {
    const id = await addTransaction({ scope: "SHARED", paidBy: "dor" });
    await signInAs("dor");
    await page.goto(`/transactions/${id}`);
    const dialog = await openDialog(page, page.getByRole("button", { name: "מחיקה" }));
    await db.query(`UPDATE "transaction" SET "amountAgorot" = 99900, version = 2 WHERE id = $1`, [
      id,
    ]);
    await dialog.getByRole("button", { name: "מחיקה" }).click();
    await expect(dialog.getByText(/השתנתה בינתיים, ולא נמחקה/)).toBeVisible();
    await expect(dialog).toContainText(formatMoney(99_900));
    expect(await row(id)).toMatchObject({ deletedAt: null });
  });
});
