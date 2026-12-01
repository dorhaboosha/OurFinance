import { addPaymentMethod, db, expect, openDialog, test } from "./fixtures";

// Spec 7.1: at the first sign-in, a user with no payment methods gets a short screen to
// add them, which they can skip. It doesn't come back.

test.beforeEach(async () => {
  await db.query(`UPDATE member SET "welcomedAt" = NULL WHERE key = 'dor'`);
});

test("a new user can add payment methods, then continue @mobile", async ({ page, signInAs }) => {
  await signInAs("dor");
  await page.goto("/");
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "הוסף את אמצעי התשלום שלך" }),
  ).toBeVisible();

  const dialog = await openDialog(page, page.getByRole("button", { name: "הוספת אמצעי תשלום" }));
  await dialog.getByLabel("שם אמצעי התשלום").fill("כרטיס אשראי");
  await dialog.getByRole("button", { name: "שמירה" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("listitem").filter({ hasText: "כרטיס אשראי" })).toBeVisible();

  await page.getByRole("button", { name: "המשך" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { level: 1, name: "הסקירה שלי" })).toBeVisible();
});

test("a new user can skip it, and it doesn't come back", async ({ page, signInAs }) => {
  await signInAs("dor");
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/welcome$/);
  await page.getByRole("button", { name: "דילוג בינתיים" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/");

  await page.goto("/transactions");
  await expect(page.getByRole("heading", { level: 1, name: "כל התנועות" })).toBeVisible();
  // Going to /welcome itself now leads home.
  await page.goto("/welcome");
  await expect(page).toHaveURL((url) => url.pathname === "/");
});

test("a user who already has payment methods doesn't get it", async ({ page, signInAs }) => {
  await addPaymentMethod("dor", "מזומן");
  await signInAs("dor");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "הסקירה שלי" })).toBeVisible();
});

test("only the user who hasn't been past it gets it", async ({ page, signInAs }) => {
  await signInAs("maayan");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "הסקירה שלי" })).toBeVisible();
});
