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

// Notifications (spec 14): a change to a shared transaction, in the other member's bell.

test.beforeEach(async () => {
  await addPaymentMethod("dor", "ויזה של דור");
  await addPaymentMethod("maayan", "ויזה של מעיין");
});

const bell = (page: Page) => page.getByRole("banner").getByRole("button", { name: /^התראות/ });

/** Opens the bell's list. Retried: a click before React has hydrated the button does nothing. */
async function openBell(page: Page) {
  const list = page.getByRole("dialog", { name: "התראות" });
  await expect(async () => {
    await bell(page).click({ timeout: 1000 });
    await expect(list).toBeVisible({ timeout: 2000 });
  }).toPass();
  await expect(list.getByText("טוען התראות…")).toHaveCount(0);
  return list;
}

/** Dor changes a shared expense of 350 ₪ to 400 ₪. */
async function dorEdits(page: Page, id: string) {
  await page.goto(`/transactions/${id}`);
  const dialog = await openDialog(page, page.getByRole("button", { name: "עריכה" }));
  await dialog.getByLabel("סכום").fill("400");
  await dialog.getByRole("button", { name: "שמירה" }).click();
  await expect(dialog).toBeHidden();
}

test("an edit reaches the partner's bell, which marks it read when opened @mobile", async ({
  page,
  signInAs,
}) => {
  const id = await addTransaction({ scope: "SHARED", paidBy: "dor" });
  await signInAs("dor");
  await dorEdits(page, id);
  // Not for whoever made the change.
  await expect(bell(page)).toHaveAccessibleName("התראות");

  await signInAs("maayan");
  await page.goto("/");
  await expect(bell(page)).toHaveAccessibleName("התראות, 1 חדשה");
  await expect(page.getByTestId("notification-count")).toHaveText("1");

  const list = await openBell(page);
  const item = list.getByRole("listitem");
  await expect(item).toContainText("דור · שינוי בהוצאה משותפת");
  await expect(item).toContainText(`${formatMoney(40_000)} · סופר · 1.11.2026 · ויזה של דור`);
  await expect(item).toContainText(`סכום: ${formatMoney(35_000)} ← ${formatMoney(40_000)}`);
  await expect(list).not.toContainText("קודמות");
  // Read once shown.
  await expect(bell(page)).toHaveAccessibleName("התראות");
  await expect(page.getByTestId("notification-count")).toHaveCount(0);
  expect(await accessibilityViolations(page)).toEqual([]);
  if (test.info().project.name === "mobile") expect(await smallTouchTargets(page)).toEqual([]);

  // Still read after a reload, and now under "earlier".
  await page.reload();
  await expect(bell(page)).toHaveAccessibleName("התראות");
  const again = await openBell(page);
  await expect(again).toContainText("אין התראות חדשות.");
  await expect(again.getByRole("region", { name: "קודמות" })).toContainText("שינוי בהוצאה");

  await again.getByRole("link", { name: "מעבר להוצאה" }).click();
  await expect(page).toHaveURL(`/transactions/${id}`);
  await expect(again).toBeHidden();
  await expect(page.getByRole("main")).toContainText(formatMoney(40_000));
});

test("a deleted transaction's notification keeps its details, and says it's gone", async ({
  page,
  signInAs,
}) => {
  const id = await addTransaction({ scope: "SHARED", paidBy: "maayan" });
  await signInAs("maayan");
  await page.goto(`/transactions/${id}`);
  const dialog = await openDialog(page, page.getByRole("button", { name: "מחיקה" }));
  await dialog.getByRole("button", { name: "מחיקה" }).click();
  await expect(page.getByText("ההוצאה נמחקה.")).toBeVisible();

  await signInAs("dor");
  await page.goto("/");
  const list = await openBell(page);
  const item = list.getByRole("listitem");
  await expect(item).toContainText("מעיין · הוצאה משותפת נמחקה");
  await expect(item).toContainText(`${formatMoney(35_000)} · סופר · 1.11.2026 · ויזה של מעיין`);
  await expect(item).toContainText("התנועה נמחקה.");
  await expect(item.getByRole("link")).toHaveCount(0);
});

test("a reload that fails says so, above the list from before", async ({
  page,
  pageErrors,
  signInAs,
}) => {
  const id = await addTransaction({ scope: "SHARED", paidBy: "dor" });
  await signInAs("dor");
  await dorEdits(page, id);
  await signInAs("maayan");
  await page.goto("/");
  const list = await openBell(page);
  await expect(list).toContainText("שינוי בהוצאה משותפת");
  await list.getByRole("button", { name: "סגירה" }).click();
  await expect(list).toBeHidden();

  await page.route("/api/notifications", (route) => route.fulfill({ status: 500 }));
  await bell(page).click();
  await expect(list.getByText("טעינת ההתראות נכשלה.", { exact: false })).toBeVisible();
  await expect(list).toContainText("שינוי בהוצאה משותפת");
  // The failed request the test made, logged by the browser.
  pageErrors.splice(
    0,
    pageErrors.length,
    ...pageErrors.filter((error) => !error.includes("status of 500")),
  );
});

test("none when the partner turned notifications off", async ({ page, signInAs }) => {
  const id = await addTransaction({ scope: "SHARED", paidBy: "dor" });
  // Turned off in settings (settings.spec.ts tests the switch).
  await db.query(`UPDATE member SET "notificationsEnabled" = false WHERE key = 'maayan'`);
  await signInAs("dor");
  await dorEdits(page, id);
  await signInAs("maayan");
  await page.goto("/");
  await expect(bell(page)).toHaveAccessibleName("התראות");
});
