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
  await expect(page.getByRole("banner")).toContainText("OurFinance");
  await expect(page.getByRole("heading", { level: 1, name: "הסקירה שלי" })).toBeVisible();
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#b45309");
});

// Every page, signed in where needed, and the welcome screen as a new user sees it.
const PAGES: { path: string; heading: RegExp; signedIn: boolean; welcome?: boolean }[] = [
  { path: "/login", heading: /ברוכים הבאים/, signedIn: false },
  { path: "/privacy", heading: /מדיניות פרטיות/, signedIn: false },
  { path: "/", heading: /הסקירה שלי/, signedIn: true },
  { path: "/partner", heading: /הסקירה של מעיין/, signedIn: true },
  { path: "/shared", heading: /סקירה משותפת/, signedIn: true },
  { path: "/transactions", heading: /כל התנועות/, signedIn: true },
  { path: "/settings", heading: /הגדרות/, signedIn: true },
  { path: "/welcome", heading: /הוסף את אמצעי התשלום שלך/, signedIn: true, welcome: true },
];

for (const { path, heading, signedIn, welcome } of PAGES) {
  async function open(page: import("@playwright/test").Page, signInAs: (key: "dor") => unknown) {
    if (welcome) await db.query(`UPDATE member SET "welcomedAt" = NULL WHERE key = 'dor'`);
    if (signedIn) await signInAs("dor");
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    // Streamed sections (settings) are in place too.
    await expect(page.locator(".chakra-skeleton")).toHaveCount(0);
  }

  test(`${path} has no accessibility violations @mobile`, async ({ page, signInAs }) => {
    await open(page, signInAs);
    expect(await accessibilityViolations(page)).toEqual([]);
  });

  test(`on a phone, everything tappable on ${path} is at least 44×44 px @mobile`, async ({
    page,
    signInAs,
  }) => {
    test.skip(test.info().project.name !== "mobile", "phone only");
    await open(page, signInAs);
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
