import { db, expect, test } from "./fixtures";

// Spec 8.1, 8.2: four main screens; a top bar on computers and a bottom bar on phones,
// never both; settings and the bell in the header.

const SCREENS = [
  { name: "הסקירה שלי", path: "/" },
  { name: "הסקירה של מעיין", path: "/partner" },
  { name: "סקירה משותפת", path: "/shared" },
  { name: "כל התנועות", path: "/transactions" },
];

test("one navigation bar, at the top on a computer and at the bottom on a phone @mobile", async ({
  page,
  signInAs,
}) => {
  await signInAs("dor");
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "ניווט ראשי" });
  await expect(nav).toHaveCount(1);
  const box = (await nav.boundingBox())!;
  const viewport = page.viewportSize()!;
  if (test.info().project.name === "mobile") {
    expect(box.y + box.height).toBeCloseTo(viewport.height, -1);
  } else {
    expect(box.y).toBeLessThan(150);
  }
});

test("the navigation goes to each main screen and marks the current one @mobile", async ({
  page,
  signInAs,
}) => {
  await signInAs("dor");
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "ניווט ראשי" });
  for (const { name, path } of SCREENS) {
    const link = nav.getByRole("link", { name });
    await link.click();
    await expect(page).toHaveURL((url) => url.pathname === path);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(link).toHaveAttribute("aria-current", "page");
  }
});

test("the partner's screen is named after their current display name", async ({
  page,
  signInAs,
}) => {
  await db.query(`UPDATE member SET "displayName" = 'מעייני' WHERE key = 'maayan'`);
  await signInAs("dor");
  await page.goto("/partner");
  await expect(page.getByRole("heading", { level: 1, name: "הסקירה של מעייני" })).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "ניווט ראשי" })
      .getByRole("link", { name: "הסקירה של מעייני" }),
  ).toBeVisible();

  // Signed in as Maayan, the partner is Dor.
  await signInAs("maayan");
  await page.goto("/partner");
  await expect(page.getByRole("heading", { level: 1, name: "הסקירה של דור" })).toBeVisible();
});

test("the header has the settings and an empty notifications bell @mobile", async ({
  page,
  signInAs,
}) => {
  await signInAs("dor");
  await page.goto("/");
  const header = page.getByRole("banner");
  // Retried: a click before React has hydrated the button does nothing.
  await expect(async () => {
    await header.getByRole("button", { name: "התראות" }).click({ timeout: 1000 });
    await expect(page.getByText("אין התראות חדשות.")).toBeVisible({ timeout: 2000 });
  }).toPass();
  await page.keyboard.press("Escape");
  await header.getByRole("link", { name: "הגדרות" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { level: 1, name: "הגדרות" })).toBeVisible();
});
