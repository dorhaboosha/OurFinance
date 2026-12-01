import { SECURITY_HEADERS } from "../../src/config/security-headers";
import { accessibilityViolations, db, expect, smallTouchTargets, test } from "./fixtures";

test("the home page is in Hebrew, right to left, with the app's name @mobile", async ({
  page,
  signInAs,
}) => {
  await signInAs("dor");
  await page.goto("/");
  await expect(page).toHaveTitle("OurFinance");
  await expect(page.locator("html")).toHaveAttribute("lang", "he");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1, name: "OurFinance" })).toBeVisible();
  await expect(page.getByText("שלום, דור.")).toBeVisible();
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#b45309");
});

test("the display name saved in the database is the one shown", async ({ page, signInAs }) => {
  await db.query(`UPDATE member SET "displayName" = 'מעייני' WHERE key = 'maayan'`);
  await signInAs("maayan");
  await page.goto("/");
  await expect(page.getByText("שלום, מעייני.")).toBeVisible();
});

for (const path of ["/", "/login", "/privacy"]) {
  test(`${path} has no accessibility violations @mobile`, async ({ page, signInAs }) => {
    if (path === "/") await signInAs("dor");
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await accessibilityViolations(page)).toEqual([]);
  });

  test(`on a phone, everything tappable on ${path} is at least 44×44 px @mobile`, async ({
    page,
    signInAs,
  }) => {
    test.skip(test.info().project.name !== "mobile", "phone only");
    if (path === "/") await signInAs("dor");
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await smallTouchTargets(page)).toEqual([]);
  });
}

test("every response has the security headers, and no x-powered-by", async ({ request }) => {
  for (const path of ["/login", "/privacy", "/api/health"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    const headers = response.headers();
    for (const { key, value } of SECURITY_HEADERS) {
      expect(headers[key.toLowerCase()], `${path}: ${key}`).toBe(value);
    }
    expect(headers["x-powered-by"], path).toBeUndefined();
  }
});
