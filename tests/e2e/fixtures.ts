import { createHmac, randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type Locator, type Page } from "@playwright/test";
import pg from "pg";
import { E2E_BASE_URL, E2E_ENV } from "../../playwright.config";
import { defaultCategoryRows } from "../../src/modules/categories/defaults";
import { assertTestDatabase } from "../integration/test-database";

export { expect };

export type UserKey = "dor" | "maayan";

// Plain SQL rather than the app's Prisma client: the generated client is an ES module,
// which Playwright's CommonJS test loader cannot import. One pool per worker process;
// allowExitOnIdle lets the worker exit without an explicit end().
export const db = new pg.Pool({
  connectionString: E2E_ENV.DATABASE_URL,
  max: 2,
  allowExitOnIdle: true,
});

/**
 * Empties every table and adds what the seed creates: data_state, the two members and
 * the default categories. The members are past the first-login screen (a test that wants
 * it clears welcomedAt). Checks first that this is the test database. TRUNCATE skips the
 * no-delete triggers; a deadlock with a request the last test left running is retried.
 */
export async function resetDatabase() {
  const { rows } = await db.query<{ db: string }>("select current_database() as db");
  assertTestDatabase(rows[0].db);
  for (let attempt = 1; ; attempt += 1) {
    try {
      await db.query(
        `TRUNCATE "notification", "transaction_audit_event", "transaction", "payment_method",
          "category", "member", "data_state",
          "rate_limit", "verification", "account", "session", "user" CASCADE`,
      );
      break;
    } catch (error) {
      const deadlock = (error as { code?: string }).code === "40P01";
      if (!deadlock || attempt === 3) throw error;
    }
  }
  await db.query(`INSERT INTO data_state (id, revision) VALUES (1, 0)`);
  await db.query(
    `INSERT INTO member (key, "welcomedAt", "updatedAt")
     VALUES ('dor', now(), now()), ('maayan', now(), now())`,
  );
  for (const row of defaultCategoryRows()) {
    await db.query(
      `INSERT INTO category (id, type, name, "normalizedName", "sortOrder", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, now())`,
      [randomUUID(), row.type, row.name, row.normalizedName, row.sortOrder],
    );
  }
}

/** Adds a payment method to a member's list, at the end. */
export async function addPaymentMethod(memberKey: UserKey, name: string, isActive = true) {
  await db.query(
    `INSERT INTO payment_method (id, "memberKey", name, "normalizedName", "isActive", "sortOrder", "updatedAt")
     SELECT $1, $2, $3, $4, $5, coalesce(max("sortOrder") + 1, 0), now()
     FROM payment_method WHERE "memberKey" = $2`,
    [randomUUID(), memberKey, name, name.toLowerCase(), isActive],
  );
}

/** Adds an expense of 350 ₪ (סופר), paid with the member's first payment method. Returns its id. */
export async function addTransaction({
  scope,
  paidBy,
}: {
  scope: "PERSONAL" | "SHARED";
  paidBy: UserKey;
}): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO "transaction" (id, type, "amountAgorot", "transactionDate", "categoryId", scope,
       "ownerKey", "paidByKey", "paymentMethodId", "createdByKey", "updatedAt")
     SELECT $1, 'EXPENSE', 35000, '2026-11-01', category.id, $2::"TransactionScope",
       CASE WHEN $2 = 'PERSONAL' THEN $3 END, $3, payment_method.id, $3, now()
     FROM category, payment_method
     WHERE category.name = 'סופר' AND payment_method."memberKey" = $3
     ORDER BY payment_method."sortOrder" LIMIT 1
     RETURNING id`,
    [randomUUID(), scope, paidBy],
  );
  return rows[0].id;
}

/** Whether an item with this name is active: a category, or a member's payment method. */
export async function isActive(table: "category" | "payment_method", name: string) {
  const { rows } = await db.query<{ isActive: boolean }>(
    `SELECT "isActive" FROM ${table} WHERE name = $1`,
    [name],
  );
  return rows.map((row) => row.isActive);
}

/** The value of a Better Auth session cookie: the token, signed with the app secret. */
function signedCookieValue(token: string) {
  const signature = createHmac("sha256", E2E_ENV.BETTER_AUTH_SECRET).update(token).digest("base64");
  return encodeURIComponent(`${token}.${signature}`);
}

/**
 * Signs the page in as a user without going through Google: creates the user and a
 * session in the test database, and sets the session cookie in the browser.
 */
async function signInAs(page: Page, key: UserKey) {
  const email = key === "dor" ? E2E_ENV.USER_EMAIL_DOR : E2E_ENV.USER_EMAIL_MAAYAN;
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO "user" (id, name, email, "emailVerified", "configKey", "updatedAt")
     VALUES ($1, $2, $3, true, $4, now())
     ON CONFLICT ("configKey") DO UPDATE SET email = EXCLUDED.email
     RETURNING id`,
    [randomUUID(), key, email, key],
  );
  const userId = rows[0].id;
  const token = randomUUID().replaceAll("-", "");
  await db.query(
    `INSERT INTO session (id, token, "userId", "expiresAt", "updatedAt")
     VALUES ($1, $2, $3, now() + interval '1 hour', now())`,
    [randomUUID(), token, userId],
  );
  await page
    .context()
    .addCookies([
      { name: "better-auth.session_token", value: signedCookieValue(token), url: E2E_BASE_URL },
    ]);
  return { id: userId };
}

type Fixtures = {
  /** Every test starts with a clean database: the members and data_state only. */
  cleanDatabase: void;
  /** Browser errors collected during the test; the test fails if any remain. */
  pageErrors: string[];
  signInAs: (key: UserKey) => ReturnType<typeof signInAs>;
};

// Fixtures rather than beforeEach/afterAll hooks here: hooks declared in a shared
// module only attach to the first test file that imports it.
export const test = base.extend<Fixtures>({
  cleanDatabase: [
    async ({}, use) => {
      await resetDatabase();
      await use();
    },
    { auto: true },
  ],
  signInAs: async ({ page }, use) => {
    await use((key) => signInAs(page, key));
  },
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        // With the address: "Failed to load resource" alone doesn't say which.
        if (message.type() !== "error") return;
        const { url } = message.location();
        errors.push(url ? `${message.text()} (${url})` : message.text());
      });
      await use(errors);
      // Hydration mismatches and other runtime errors fail the test.
      expect(errors, "browser errors during the test").toEqual([]);
    },
    { auto: true },
  ],
});

/** Waits for finite animations (dialogs fading or growing in) to end. */
async function animationsFinished(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
}

/**
 * Accessibility violations on the current page (axe-core, WCAG 2.1 A and AA, spec 8.5).
 * They catch contrast, names, labels and ARIA mistakes.
 */
export async function accessibilityViolations(page: Page) {
  // Half-transparent text in the middle of a fade fails contrast.
  await animationsFinished(page);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  return results.violations.map((violation) => ({
    rule: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.slice(0, 5).map((node) => ({
      target: node.target.join(" "),
      html: node.html,
      failure: node.failureSummary,
    })),
  }));
}

/** Minimum size of anything tappable on a phone (spec 8.5). */
export const MIN_TOUCH_TARGET = 44;

/**
 * The controls smaller than 44×44 px on the page, or in the dialog open on it. A
 * checkbox or radio counts with its label; links inside a paragraph (WCAG's inline
 * exception) are skipped. Run it in the phone-sized project.
 */
export async function smallTouchTargets(page: Page) {
  await animationsFinished(page);
  return page.evaluate((min) => {
    const controls =
      'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="tab"], [role="checkbox"], [role="radio"], [role="switch"], [role="menuitem"], [role="option"]';
    // Only an open dialog: Chakra can keep a closed one in the page, hidden.
    const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]');
    const scope = [...dialogs].find((dialog) => dialog.checkVisibility()) ?? document.body;
    const seen = new Set<Element>();
    const small: string[] = [];
    for (const control of scope.querySelectorAll(controls)) {
      const target = control.closest("label") ?? control;
      if (seen.has(target)) continue;
      seen.add(target);
      // WCAG's inline exception covers only links inside a sentence, not other controls.
      if (target.matches('a[href], [role="link"]') && target.closest("p")) continue;
      const box = target.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      if (Math.round(box.width) < min || Math.round(box.height) < min) {
        const name = control.getAttribute("aria-label") ?? target.textContent ?? "";
        small.push(
          `${target.tagName.toLowerCase()} "${name.trim().slice(0, 30)}" ${Math.round(box.width)}×${Math.round(box.height)}`,
        );
      }
    }
    return small;
  }, MIN_TOUCH_TARGET);
}

/**
 * Clicks a button that opens a dialog, and returns the dialog. Retried: a click before
 * React has hydrated the button does nothing. Never clicks again once a dialog is open
 * (on a slow machine it can show late; the button is then behind it). As in OurBasket.
 */
export async function openDialog(page: Page, button: Locator) {
  const dialog = page.getByRole("dialog").or(page.getByRole("alertdialog"));
  await expect(async () => {
    if (!(await dialog.isVisible())) await button.click({ timeout: 1000 });
    await expect(dialog).toBeVisible({ timeout: 2000 });
  }).toPass();
  return dialog;
}
