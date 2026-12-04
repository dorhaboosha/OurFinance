import type { Page } from "@playwright/test";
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

// All transactions: tabs, filters, sorting and pages (spec 12); the change history (13.2).

test.beforeEach(async () => {
  await addPaymentMethod("dor", "ויזה של דור");
  await addPaymentMethod("maayan", "ויזה של מעיין");
});

const rows = (page: Page) => page.getByRole("main").getByRole("listitem");
const tab = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "אילו תנועות להציג" }).getByRole("link", { name });

/** Dor's personal expenses, of 1 ₪, 2 ₪ and so on; the first is the newest. */
async function addMany(count: number) {
  const id = await addTransaction({ scope: "PERSONAL", paidBy: "dor" });
  await db.query(
    `INSERT INTO "transaction" (id, type, "amountAgorot", "transactionDate", "categoryId", scope,
       "ownerKey", "paidByKey", "paymentMethodId", description, "createdByKey", "updatedAt")
     SELECT gen_random_uuid(), type, n * 100, DATE '2026-10-31' - n, "categoryId", scope,
       "ownerKey", "paidByKey", "paymentMethodId", 'הוצאה ' || n, "createdByKey", now()
     FROM "transaction", generate_series(1, $2) AS n WHERE id = $1`,
    [id, count],
  );
  await db.query(
    `UPDATE "transaction" SET "deletedAt" = now(), "deletedByKey" = 'dor' WHERE id = $1`,
    [id],
  );
}

/** What the browser tab keeps for the way back to the list. */
const remembered = (page: Page) => page.evaluate(() => JSON.stringify(sessionStorage));

async function openFilters(page: Page) {
  return openDialog(page, page.getByRole("button", { name: "סינון ומיון" }));
}

test("20 at a time, and going back to the list keeps its place @mobile", async ({
  page,
  signInAs,
}) => {
  await addMany(45);
  await signInAs("dor");
  await page.goto("/transactions");
  await expect(rows(page)).toHaveCount(20);
  expect(await accessibilityViolations(page)).toEqual([]);
  if (test.info().project.name === "mobile") expect(await smallTouchTargets(page)).toEqual([]);

  const more = page.getByRole("button", { name: "הצג עוד" });
  await more.scrollIntoViewIfNeeded();
  const scrolled = await page.evaluate(() => window.scrollY);
  await more.click();
  await expect(rows(page)).toHaveCount(40);
  // The user stays where they were, with the next ones below.
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - scrolled)).toBeLessThan(5);
  await more.click();
  await expect(rows(page)).toHaveCount(45);
  await expect(more).toBeHidden();

  await page.reload();
  await expect(rows(page)).toHaveCount(45);
  await page.getByRole("link", { name: /הוצאה 33/ }).click();
  await page.getByRole("link", { name: "לכל התנועות" }).click();
  await expect(rows(page)).toHaveCount(45);
});

test("the tabs: mine, and everything shared with who paid @mobile", async ({ page, signInAs }) => {
  await addTransaction({ scope: "PERSONAL", paidBy: "dor" });
  await addTransaction({ scope: "SHARED", paidBy: "maayan" });
  await signInAs("dor");
  await page.goto("/transactions");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("ויזה של דור");
  await expect(tab(page, "שלי")).toHaveAttribute("aria-current", "page");

  await tab(page, "משותפות").click();
  await expect(rows(page)).toContainText("מי שילם: מעיין");
  await expect(rows(page)).toHaveCount(1);
  await expect(tab(page, "משותפות")).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(/tab=shared/);
  expect(await accessibilityViolations(page)).toEqual([]);
});

test("filters and sorting, kept in the address until cleared @mobile", async ({
  page,
  signInAs,
}) => {
  await addMany(30);
  await db.query(
    `UPDATE "transaction" SET "categoryId" = (SELECT id FROM category WHERE name = 'גז')
     WHERE "amountAgorot" IN (300, 2500)`,
  );
  await db.query(`UPDATE category SET "isActive" = false WHERE name = 'גז'`);
  await signInAs("dor");
  await page.goto("/transactions");

  let dialog = await openFilters(page);
  expect(await accessibilityViolations(page)).toEqual([]);
  if (test.info().project.name === "mobile") expect(await smallTouchTargets(page)).toEqual([]);
  // The two dates side by side end where the other fields do.
  const left = async (label: string) => (await dialog.getByLabel(label).boundingBox())!.x;
  expect(await left("עד תאריך")).toBeCloseTo(await left("מיון"), 0);
  await dialog.getByLabel("קטגוריה").selectOption("גז (לא פעיל)");
  await dialog.getByLabel("מיון").selectOption("סכום: מהגבוה לנמוך");
  await dialog.getByRole("button", { name: "הצגת התוצאות" }).click();
  await expect(dialog).toBeHidden();
  // The second one is beyond the first 20: the database filters, not the page.
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toContainText(formatMoney(2500));
  await page.reload();
  await expect(rows(page)).toHaveCount(2);
  expect(await accessibilityViolations(page)).toEqual([]);

  // Opens with what's chosen. A category of the other type can't stay chosen.
  dialog = await openFilters(page);
  await expect(dialog.getByLabel("קטגוריה").locator("option:checked")).toHaveText("גז (לא פעיל)");
  await dialog.getByLabel("סוג").selectOption("הכנסות");
  await expect(dialog.getByLabel("קטגוריה")).toHaveValue("");
  await dialog.getByRole("button", { name: "הצגת התוצאות" }).click();
  await expect(page.getByText("אין תנועות שמתאימות לסינון.")).toBeVisible();

  await page.getByRole("button", { name: "ניקוי הסינון" }).click();
  await expect(rows(page)).toHaveCount(20);
  // The sorting isn't a filter.
  await expect(rows(page).first()).toContainText(formatMoney(3000));
});

test("searches the descriptions", async ({ page, signInAs }) => {
  await addMany(30);
  await signInAs("dor");
  await page.goto("/transactions");
  const field = page.getByRole("searchbox", { name: "חיפוש בתיאור" });
  await field.fill("הוצאה 27");
  await field.press("Enter");
  await expect(rows(page)).toHaveCount(1);
  await expect(field).toHaveValue("הוצאה 27");
  await page.getByRole("button", { name: "ניקוי הסינון" }).click();
  await expect(rows(page)).toHaveCount(20);
  await expect(field).toHaveValue("");
});

test("a link with filters says what they are; deleting returns to the same list", async ({
  page,
  signInAs,
}) => {
  await addMany(3);
  await signInAs("dor");
  const { rows: categories } = await db.query(`SELECT id FROM category WHERE name = 'סופר'`);
  // As the overview's links will (spec 9.1).
  await page.goto(`/transactions?category=${categories[0].id}&from=2026-10-01&to=2026-10-31`);
  await expect(page.getByText("1.10.2026 עד 31.10.2026 · סופר")).toBeVisible();
  // Only once React has hydrated the page.
  await expect.poll(() => remembered(page)).toContain("from=2026-10-01");
  await page.getByRole("link", { name: /הוצאה 2/ }).click();
  const back = page.getByRole("link", { name: "לכל התנועות" });
  // The address itself, so it's also there when copied or opened in a new tab.
  await expect(back).toHaveAttribute("href", /from=2026-10-01/);
  await page.reload();
  await expect(back).toHaveAttribute("href", /from=2026-10-01/);
  const dialog = await openDialog(page, page.getByRole("button", { name: "מחיקה" }));
  await dialog.getByRole("button", { name: "מחיקה" }).click();
  await expect(page).toHaveURL(/from=2026-10-01/);
  await expect(rows(page)).toHaveCount(2);
});

test("the way back is to the list as it was last, also from a transaction seen before", async ({
  page,
  signInAs,
}) => {
  await addMany(3);
  await signInAs("dor");
  await page.goto("/transactions?q=הוצאה");
  await expect.poll(() => remembered(page)).toContain("q=");
  const back = page.getByRole("link", { name: "לכל התנועות" });
  await page.getByRole("link", { name: /הוצאה 2/ }).click();
  await back.click();
  await expect(rows(page)).toHaveCount(3);
  const field = page.getByRole("searchbox", { name: "חיפוש בתיאור" });
  await field.fill("הוצאה 2");
  await field.press("Enter");
  await expect(rows(page)).toHaveCount(1);
  await page.getByRole("link", { name: /הוצאה 2/ }).click();
  await expect(back).toHaveAttribute(
    "href",
    `/transactions?${new URLSearchParams({ q: "הוצאה 2" })}`,
  );
  await back.click();
  await expect(rows(page)).toHaveCount(1);
});

test("the sign-in screen forgets the list of whoever was signed in", async ({ page, signInAs }) => {
  const id = await addTransaction({ scope: "SHARED", paidBy: "dor" });
  await signInAs("dor");
  await page.goto("/transactions?from=2026-01-01");
  await expect.poll(() => remembered(page)).toContain("from=2026-01-01");
  await page.goto(`/transactions/${id}`);
  const back = page.getByRole("link", { name: "לכל התנועות" });
  await expect(back).toHaveAttribute("href", /from=2026-01-01/);

  await page.context().clearCookies();
  await page.goto("/login");
  await expect.poll(() => remembered(page)).not.toContain("2026-01-01");
  await signInAs("maayan");
  await page.goto(`/transactions/${id}`);
  await expect(page.getByRole("button", { name: "עריכה" })).toBeVisible();
  await expect(back).toHaveAttribute("href", "/transactions");
});

test("the change history of a shared transaction @mobile", async ({ page, signInAs }) => {
  const id = await addTransaction({ scope: "SHARED", paidBy: "maayan" });
  await signInAs("dor");
  await page.goto(`/transactions/${id}`);
  // None yet: this one was written straight to the database.
  await expect(page.getByRole("button", { name: "עריכה" })).toBeVisible();
  const history = page.locator("summary", { hasText: "היסטוריית שינויים" });
  await expect(history).toBeHidden();

  const dialog = await openDialog(page, page.getByRole("button", { name: "עריכה" }));
  await dialog.getByLabel("סכום").fill("400");
  await dialog.getByLabel("תיאור").fill("קניות");
  await dialog.getByRole("button", { name: "שמירה" }).click();
  await expect(dialog).toBeHidden();
  await expect(history).toBeVisible();
  const event = page.getByRole("listitem").filter({ hasText: "נערכה" });
  await expect(event).toBeHidden();
  await history.click();
  await expect(event).toContainText("דור");
  await expect(event).toContainText(`סכום: ${formatMoney(35_000)} ← ${formatMoney(40_000)}`);
  await expect(event).toContainText("תיאור: ללא ← קניות");
  expect(await accessibilityViolations(page)).toEqual([]);
  if (test.info().project.name === "mobile") expect(await smallTouchTargets(page)).toEqual([]);
});
