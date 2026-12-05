import type { Page } from "@playwright/test";
import { localDate } from "../../src/lib/dates";
import { formatMoney } from "../../src/lib/money";
import { addMonths, formatMonth, monthOf } from "../../src/lib/months";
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

// The three overviews (spec 9–11) and the charts (17). addTransaction's are 350 ₪ each, in
// November 2026.

test.beforeEach(async () => {
  await addPaymentMethod("dor", "ויזה של דור");
  await addPaymentMethod("maayan", "ויזה של מעיין");
});

/** Turns an expense into an income of the same sum. */
async function makeIncome(id: string) {
  await db.query(
    `UPDATE "transaction" SET type = 'INCOME',
       "categoryId" = (SELECT id FROM category WHERE name = 'משכורת') WHERE id = $1`,
    [id],
  );
}

/** Moves every transaction to today, in Israel: the chart's last month. */
async function moveToToday() {
  await db.query(
    `UPDATE "transaction" SET "transactionDate" = (now() AT TIME ZONE 'Asia/Jerusalem')::date`,
  );
}

const sum = (page: Page, label: string) =>
  page.getByRole("term").filter({ hasText: label }).locator("xpath=following-sibling::dd[1]");

async function expectAccessible(page: Page) {
  expect(await accessibilityViolations(page)).toEqual([]);
  if (test.info().project.name === "mobile") expect(await smallTouchTargets(page)).toEqual([]);
}

test("the personal overview adds up the month, and a category opens its transactions @mobile", async ({
  page,
  signInAs,
}) => {
  await makeIncome(await addTransaction({ scope: "PERSONAL", paidBy: "dor" }));
  await addTransaction({ scope: "PERSONAL", paidBy: "dor" });
  await addTransaction({ scope: "SHARED", paidBy: "dor" });
  await addTransaction({ scope: "SHARED", paidBy: "maayan" });
  await signInAs("dor");
  await page.goto("/?month=2026-11");
  await expect(sum(page, "הכנסות")).toHaveText(formatMoney(35_000));
  await expect(sum(page, "הוצאות")).toHaveText(formatMoney(70_000));
  await expect(page.getByText(`אישיות: ${formatMoney(35_000)}`)).toBeVisible();
  await expect(page.getByText(`משותפות: ${formatMoney(35_000)}`)).toBeVisible();
  await expect(sum(page, "הפרש")).toHaveText(formatMoney(-35_000));
  await expect(page.getByText("ההוצאות גבוהות מההכנסות")).toBeVisible();
  await expectAccessible(page);

  const category = page.getByRole("main").getByRole("link", { name: /סופר/ });
  await expect(category).toContainText("100%");
  await category.click();
  await expect(page.getByText("1.11.2026 עד 30.11.2026 · סופר")).toBeVisible();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(2);
  await page.goBack();
  await expect(sum(page, "הוצאות")).toHaveText(formatMoney(70_000));
  await expect(page.getByText("נובמבר 2026", { exact: true }).first()).toBeVisible();
});

test("a new transaction is in the sums at once", async ({ page, signInAs }) => {
  await signInAs("dor");
  await page.goto("/");
  await expect(page.getByText("אין עדיין תנועות בחודש הזה.")).toBeVisible();
  await expect(sum(page, "הוצאות")).toHaveText(formatMoney(0));
  const dialog = await openDialog(page, page.getByRole("button", { name: "הוספת תנועה" }));
  await dialog.getByLabel("סכום").fill("120");
  await dialog.getByLabel("קטגוריה").selectOption("סופר");
  await dialog.getByLabel("אמצעי תשלום").selectOption("ויזה של דור");
  await dialog.getByRole("button", { name: "שמירה" }).click();
  await expect(dialog).toBeHidden();
  await expect(sum(page, "הוצאות")).toHaveText(formatMoney(12_000));
});

for (const path of ["/", "/partner", "/shared"]) {
  test(`${path} moves between months, kept in the address @mobile`, async ({ page, signInAs }) => {
    await signInAs("dor");
    await page.goto(`${path}?month=2026-03`);
    const picker = page.getByRole("region", { name: "חודש" });
    await expect(picker).toContainText("מרץ 2026");
    await expect(picker).toContainText("חודש 3");
    const previous = picker.getByRole("button", { name: "החודש הקודם" });
    // Retried: a click before React has hydrated the button does nothing.
    await expect(async () => {
      await previous.click({ timeout: 1000 });
      await expect(picker).not.toContainText("מרץ", { timeout: 1000 });
    }).toPass();
    // Right after one another: each counts.
    await page.goto(`${path}?month=2026-03`);
    await expect(async () => {
      if (await picker.getByText("מרץ 2026").isVisible()) await previous.dblclick();
      await expect(picker).toContainText("ינואר 2026", { timeout: 1000 });
    }).toPass();
    await expect(page).toHaveURL(`${path}?month=2026-01`);
    await page.reload();
    await expect(picker).toContainText("ינואר 2026");

    const next = picker.getByRole("button", { name: "החודש הבא" });
    const current = picker.getByRole("button", { name: "החודש", exact: true });
    await expect(next).toBeEnabled();
    await expect(async () => {
      if (await current.isVisible()) await current.click({ timeout: 1000 });
      await expect(page).toHaveURL(path, { timeout: 1000 });
    }).toPass();
    await expect(next).toBeDisabled();
    await expect(current).toBeHidden();
  });
}

test("a page left open into a new month still goes to the month it called this one", async ({
  page,
  signInAs,
}) => {
  const current = monthOf(localDate());
  await signInAs("dor");
  await page.goto(`/?month=${addMonths(current, -1)}`);
  // The browser is already in the next month; the page isn't.
  const [year, month] = addMonths(current, 1).split("-").map(Number);
  await page.clock.setFixedTime(new Date(Date.UTC(year, month - 1, 2)));
  const picker = page.getByRole("region", { name: "חודש" });
  await expect(async () => {
    if (await picker.getByText(formatMonth(addMonths(current, -1))).isVisible()) {
      await picker.getByRole("button", { name: "החודש הבא" }).click({ timeout: 1000 });
    }
    await expect(picker).toContainText(formatMonth(current), { timeout: 1000 });
  }).toPass();
  await expect(page).toHaveURL(`/?month=${current}`);
});

test("the partner's overview: their personal sums, with no way to a transaction @mobile", async ({
  page,
  signInAs,
}) => {
  const secret = await addTransaction({ scope: "PERSONAL", paidBy: "maayan" });
  await db.query(`UPDATE "transaction" SET description = 'סוד' WHERE id = $1`, [secret]);
  await addTransaction({ scope: "SHARED", paidBy: "maayan" });
  await addTransaction({ scope: "PERSONAL", paidBy: "dor" });
  await signInAs("dor");
  await page.goto("/partner?month=2026-11");
  const main = page.getByRole("main");
  await expect(main.getByRole("listitem").filter({ hasText: "סופר" })).toContainText(
    formatMoney(70_000),
  );
  await expect(main.getByRole("link")).toHaveCount(0);
  expect(await page.content()).not.toContain("סוד");
  expect(await page.content()).not.toContain(secret);
  await expectAccessible(page);

  await page.goto(`/transactions/${secret}`);
  await expect(page.getByText("התנועה לא נמצאה")).toBeVisible();
});

test("a partner who hasn't signed in yet has an empty overview that says so", async ({
  page,
  signInAs,
}) => {
  await db.query(`UPDATE member SET "welcomedAt" = NULL WHERE key = 'maayan'`);
  await signInAs("dor");
  await page.goto("/partner");
  await expect(page.getByText(/הסכומים של מעיין יופיעו אחרי הכניסה הראשונה/)).toBeVisible();
});

test("the shared overview: everything shared, not who paid, and incomes only if there are any @mobile", async ({
  page,
  signInAs,
}) => {
  await addTransaction({ scope: "SHARED", paidBy: "dor" });
  await addTransaction({ scope: "SHARED", paidBy: "maayan" });
  await addTransaction({ scope: "PERSONAL", paidBy: "dor" });
  await signInAs("dor");
  await page.goto("/shared?month=2026-11");
  const main = page.getByRole("main");
  await expect(sum(page, "הוצאות משותפות")).toHaveText(formatMoney(70_000));
  await expect(main).not.toContainText("מעיין");
  await expect(main).not.toContainText("הכנסות משותפות");

  await makeIncome(await addTransaction({ scope: "SHARED", paidBy: "maayan" }));
  await page.reload();
  await expect(sum(page, "הכנסות משותפות")).toHaveText(formatMoney(35_000));
  await expectAccessible(page);

  await main.getByRole("link", { name: /סופר/ }).click();
  await expect(page).toHaveURL(/tab=shared/);
  await expect(main.getByRole("listitem")).toHaveCount(2);
  await expect(main.getByRole("listitem").first()).toContainText("מי שילם");
});

test("the chart: twelve months, six at a time on a phone, and in a table @mobile", async ({
  page,
  signInAs,
}) => {
  await makeIncome(await addTransaction({ scope: "PERSONAL", paidBy: "dor" }));
  await addTransaction({ scope: "SHARED", paidBy: "dor" });
  await moveToToday();
  await signInAs("dor");
  // The month chosen doesn't change it.
  await page.goto("/?month=2026-01");
  const months = page.locator(".recharts-xAxis .recharts-cartesian-axis-tick");
  const bars = page.locator(".recharts-bar-rectangle path");
  await expect(bars).toHaveCount(2);
  if (test.info().project.name === "mobile") {
    await expect(months).toHaveCount(6);
    const earlier = page.getByRole("button", { name: "חודשים קודמים" });
    await earlier.scrollIntoViewIfNeeded();
    await earlier.click();
    await expect(bars).toHaveCount(0);
    await expect(months).toHaveCount(6);
    await page.getByRole("button", { name: "חודשים אחרונים" }).click();
    await expect(bars).toHaveCount(2);
  } else {
    await expect(months).toHaveCount(12);
    // This month is on the left, and pointing at it says its sums.
    const box = (await page.locator(".recharts-wrapper").boundingBox())!;
    await page.mouse.move(box.x + 20, box.y + 100);
    const tooltip = page.locator(".recharts-tooltip-wrapper");
    await expect(tooltip).toContainText(`הכנסות${formatMoney(35_000)}`);
    await expect(tooltip).toContainText(`הוצאות${formatMoney(35_000)}`);
  }

  await page.getByText("הנתונים בטבלה").click();
  const table = page.getByRole("table");
  await expect(table.getByRole("row")).toHaveCount(13);
  await expect(table.getByRole("row").nth(1)).toContainText(formatMoney(35_000));
  await expect(table.getByRole("row").nth(2)).toContainText(formatMoney(0));
  await expectAccessible(page);
});
