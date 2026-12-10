import type { Page, Request } from "@playwright/test";
import { formatMoney } from "../../src/lib/money";
import {
  accessibilityViolations,
  addPaymentMethod,
  addTransaction,
  db,
  expect,
  openDialog,
  test,
} from "./fixtures";

// Keeping screens current and the connection (spec 15, 16). Real-time events need the
// real Pusher, which tests never use (see E2E_ENV): live sync between two devices is
// checked by hand. These cover the rest: reloading on return, the connection notice,
// saving blocked without a connection, and the private channel's permission.

test.beforeEach(async () => {
  await addPaymentMethod("dor", "ויזה של דור");
  await addPaymentMethod("maayan", "ויזה של מעיין");
});

/** Fires the browser's "app is visible again" event, as when returning to the tab. */
async function returnToApp(page: Page) {
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
}

/** A page data reload: a Next.js data request that isn't a link prefetch. */
function isReload(request: Request) {
  const headers = request.headers();
  return headers["rsc"] === "1" && !headers["next-router-prefetch"];
}

/** The page's data reloads from now on. */
function countReloads(page: Page) {
  let count = 0;
  page.on("request", (request) => {
    if (isReload(request)) count += 1;
  });
  return () => count;
}

/** Another member's change, straight in the database: the amount, as from a save. */
async function changeAmount(id: string, agorot: number) {
  await db.query(
    `UPDATE "transaction" SET "amountAgorot" = $2, version = version + 1 WHERE id = $1`,
    [id, agorot],
  );
}

/** The transaction's page, once it can react to returning (hydrated, nothing loading). */
async function openTransaction(page: Page, id: string) {
  await page.goto(`/transactions/${id}`);
  await expect(page.getByRole("button", { name: "עריכה" })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

const notice = (page: Page) => page.getByTestId("connection-notice");

test.describe("coming back to the app", () => {
  test("shows changes made on the other device meanwhile @mobile", async ({ page, signInAs }) => {
    const id = await addTransaction({ scope: "SHARED", paidBy: "maayan" });
    await signInAs("dor");
    await openTransaction(page, id);
    await expect(page.getByRole("main")).toContainText(formatMoney(35_000));

    await changeAmount(id, 12_300);
    await returnToApp(page);
    await expect(page.getByRole("main")).toContainText(formatMoney(12_300));
  });

  test("reloads once when visible again and back online together", async ({ page, signInAs }) => {
    const id = await addTransaction({ scope: "SHARED", paidBy: "dor" });
    await signInAs("dor");
    await openTransaction(page, id);
    const reloads = countReloads(page);
    // However long the server check takes, the reload follows it.
    const reloaded = page.waitForResponse((response) => isReload(response.request()), {
      timeout: 15_000,
    });
    await page.evaluate(() => {
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("online"));
    });
    await reloaded;
    // A second one would come within the gap after the first (MIN_GAP_MS, 1 second).
    await page.waitForTimeout(1_500);
    expect(reloads()).toBe(1);
  });

  test("keeps an open form and what was typed, and takes the other changes", async ({
    page,
    signInAs,
  }) => {
    const id = await addTransaction({ scope: "SHARED", paidBy: "dor" });
    await signInAs("dor");
    await openTransaction(page, id);
    const dialog = await openDialog(page, page.getByRole("button", { name: "עריכה" }));
    await dialog.getByLabel("תיאור").fill("ארוחה");
    await changeAmount(id, 12_300);
    await returnToApp(page);

    // The amount the user didn't touch is the new one; the description stays as typed.
    await expect(dialog.getByLabel("סכום")).toHaveValue("123");
    await expect(dialog.getByLabel("תיאור")).toHaveValue("ארוחה");
    await dialog.getByRole("button", { name: "שמירה" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("main")).toContainText("ארוחה");
  });

  test("a field both changed isn't saved over silently: the save is refused and says so", async ({
    page,
    signInAs,
  }) => {
    const id = await addTransaction({ scope: "SHARED", paidBy: "dor" });
    await signInAs("dor");
    await openTransaction(page, id);
    const dialog = await openDialog(page, page.getByRole("button", { name: "עריכה" }));
    await dialog.getByLabel("סכום").fill("400");
    await changeAmount(id, 12_300); // the other member changed the amount too
    await returnToApp(page);
    // The reload is in (the page behind the dialog, hidden from the accessibility tree,
    // shows it); the form keeps what was typed.
    await expect(page.locator("main")).toContainText(formatMoney(12_300));
    await expect(dialog.getByLabel("סכום")).toHaveValue("400");

    await dialog.getByRole("button", { name: "שמירה" }).click();
    await expect(dialog.getByText(/התנועה השתנתה בינתיים/)).toBeVisible();
    expect((await db.query(`SELECT "amountAgorot" FROM "transaction"`)).rows).toEqual([
      { amountAgorot: 12_300 },
    ]);
    // Seen: the next save goes.
    await dialog.getByRole("button", { name: "שמירה" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("main")).toContainText(formatMoney(40_000));
  });

  test("deleted on the other device: the open form stays, says so, and can't be saved @mobile", async ({
    page,
    signInAs,
  }) => {
    const id = await addTransaction({ scope: "SHARED", paidBy: "maayan" });
    await signInAs("dor");
    await openTransaction(page, id);
    const dialog = await openDialog(page, page.getByRole("button", { name: "עריכה" }));
    await dialog.getByLabel("סכום").fill("400");
    await db.query(
      `UPDATE "transaction" SET "deletedAt" = now(), "deletedByKey" = 'maayan' WHERE id = $1`,
      [id],
    );
    await returnToApp(page);

    await expect(dialog.getByText("התנועה כבר לא קיימת.")).toBeVisible();
    await expect(dialog.getByLabel("סכום")).toHaveValue("400");
    await expect(dialog.getByRole("button", { name: "שמירה" })).toBeDisabled();
    // Behind it, the page already says it's gone.
    await dialog.getByRole("button", { name: "ביטול" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("התנועה לא נמצאה.")).toBeVisible();
    await expect(page.getByRole("button", { name: "עריכה" })).toHaveCount(0);
  });

  test("the bell's count follows a new notification", async ({ page, signInAs }) => {
    const id = await addTransaction({ scope: "SHARED", paidBy: "maayan" });
    await signInAs("dor");
    await openTransaction(page, id);
    const bell = page.getByRole("banner").getByRole("button", { name: /^התראות/ });
    await expect(bell).toHaveAccessibleName("התראות");
    await db.query(
      `INSERT INTO notification (id, "recipientKey", "actorKey", "transactionId", action, snapshot)
       VALUES (gen_random_uuid(), 'dor', 'maayan', $1, 'UPDATE', '{}')`,
      [id],
    );
    await returnToApp(page);
    await expect(bell).toHaveAccessibleName("התראות, 1 חדשה");
  });
});

test.describe("without a connection", () => {
  test("says so, blocks saving, and catches up when it's back @mobile", async ({
    page,
    signInAs,
    pageErrors,
  }) => {
    const id = await addTransaction({ scope: "SHARED", paidBy: "dor" });
    await signInAs("dor");
    await openTransaction(page, id);
    const dialog = await openDialog(page, page.getByRole("button", { name: "עריכה" }));
    await dialog.getByLabel("תיאור").fill("ארוחה");

    await page.context().setOffline(true);
    await expect(notice(page)).toHaveText(
      "אין חיבור לאינטרנט. המידע המוצג עשוי להיות לא עדכני, ואי אפשר לשמור שינויים עד שהחיבור יחזור.",
    );
    await expect(dialog.getByText("אין חיבור כרגע, ולכן אי אפשר לשמור.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "שמירה" })).toBeDisabled();
    expect(await accessibilityViolations(page)).toEqual([]);
    await dialog.getByRole("button", { name: "ביטול" }).click();
    await expect(page.getByRole("button", { name: "עריכה" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "מחיקה" })).toBeDisabled();

    await changeAmount(id, 12_300); // on the other device, meanwhile
    await page.context().setOffline(false);
    await expect(notice(page)).toHaveCount(0);
    await expect(page.getByRole("main")).toContainText(formatMoney(12_300));
    await expect(page.getByRole("button", { name: "עריכה" })).toBeEnabled();
    // Scripts the page happened to be fetching (Next.js prefetches links in view) fail
    // while offline: expected, and fetched again later.
    pageErrors.splice(
      0,
      pageErrors.length,
      ...pageErrors.filter((error) => !error.includes("ERR_INTERNET_DISCONNECTED")),
    );
  });

  test("a save that can't reach the server keeps the form, and the notice stays until a retry works", async ({
    page,
    signInAs,
    pageErrors,
  }) => {
    const id = await addTransaction({ scope: "SHARED", paidBy: "dor" });
    await signInAs("dor");
    await openTransaction(page, id);
    const dialog = await openDialog(page, page.getByRole("button", { name: "עריכה" }));
    await dialog.getByLabel("סכום").fill("400");
    // The server is down: the save and the checks that follow get nothing back.
    await page.route("**/*", (route) =>
      route.request().method() === "POST" || route.request().url().endsWith("/api/health")
        ? route.abort()
        : route.continue(),
    );
    await dialog.getByRole("button", { name: "שמירה" }).click();

    await expect(dialog.getByText(/השמירה נכשלה/)).toBeVisible();
    await expect(dialog.getByLabel("סכום")).toHaveValue("400");
    await expect(notice(page)).toContainText("לא ניתן להתחבר לשרת כרגע. מנסים שוב…");
    await expect(dialog.getByRole("button", { name: "שמירה" })).toBeDisabled();
    // A retry (after 2 seconds, then 5) still fails: the notice stays.
    await page.waitForTimeout(2_500);
    await expect(notice(page)).toBeVisible();

    // Back: the next retry works, and saving is possible again; nothing was sent later.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await expect(notice(page)).toHaveCount(0, { timeout: 10_000 });
    expect((await db.query(`SELECT "amountAgorot" FROM "transaction"`)).rows).toEqual([
      { amountAgorot: 35_000 },
    ]);
    await dialog.getByRole("button", { name: "שמירה" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("main")).toContainText(formatMoney(40_000));
    // The browser logs the requests the test blocked, as expected; nothing else.
    pageErrors.splice(
      0,
      pageErrors.length,
      ...pageErrors.filter((error) => !/net::ERR_FAILED|Failed to fetch/.test(error)),
    );
  });
});

test.describe("the private channel's permission", () => {
  const form = (channel: string) => ({ socket_id: "1234.5678", channel_name: channel });

  test("is refused when signed out", async ({ page }) => {
    const response = await page.request.post("/api/pusher/auth", {
      form: form("private-ourfinance"),
    });
    expect(response.status()).toBe(403);
  });

  test("is given to a signed-in member, for the app's channel only", async ({ page, signInAs }) => {
    await signInAs("maayan");
    const ok = await page.request.post("/api/pusher/auth", { form: form("private-ourfinance") });
    expect(ok.status()).toBe(200);
    expect((await ok.json()).auth).toMatch(/^e2e-pusher-key:[0-9a-f]{64}$/);

    const other = await page.request.post("/api/pusher/auth", { form: form("private-other") });
    expect(other.status()).toBe(403);
  });
});
