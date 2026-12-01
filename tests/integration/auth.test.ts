import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  EMAIL_NOT_VERIFIED,
  NOT_ALLOWED,
  assignConfigKey,
  rejectOrRebindSessionUser,
  rejectUnlistedOrUnverified,
} from "@/modules/auth/hooks";
import { createMembers, createUser, resetDatabase } from "./helpers";

vi.stubEnv("USER_EMAIL_DOR", "dor@example.com");
vi.stubEnv("USER_EMAIL_MAAYAN", "maayan@example.com");

beforeEach(resetDatabase);

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

describe("rejectUnlistedOrUnverified", () => {
  it("allows the two configured emails when Google verified them", () => {
    expect(
      rejectUnlistedOrUnverified({ user: { email: "dor@example.com", emailVerified: true } }),
    ).toBeUndefined();
    expect(
      rejectUnlistedOrUnverified({ user: { email: "Maayan@Example.com", emailVerified: true } }),
    ).toBeUndefined();
  });

  it("rejects an allowed email that Google did not verify", () => {
    for (const emailVerified of [false, undefined, "true"]) {
      expect(
        rejectUnlistedOrUnverified({ user: { email: "dor@example.com", emailVerified } }),
      ).toEqual({ error: EMAIL_NOT_VERIFIED });
    }
  });

  it("rejects any other email, or a missing one, verified or not", () => {
    expect(
      rejectUnlistedOrUnverified({ user: { email: "stranger@example.com", emailVerified: true } }),
    ).toEqual({ error: NOT_ALLOWED });
    expect(rejectUnlistedOrUnverified({ user: { emailVerified: true } })).toEqual({
      error: NOT_ALLOWED,
    });
  });
});

describe("assignConfigKey", () => {
  it("adds the matching user key to a new user", async () => {
    const result = await assignConfigKey({ email: "maayan@example.com", name: "Maayan" });
    expect(result).toEqual({
      data: { email: "maayan@example.com", name: "Maayan", configKey: "maayan" },
    });
  });

  it("blocks creating a user that is not on the allowlist", async () => {
    expect(await assignConfigKey({ email: "stranger@example.com" })).toBe(false);
  });

  it("frees the key from the old account after the env email changed, and only that", async () => {
    // USER_EMAIL_MAAYAN used to be another Google account, which still holds the key.
    const old = await createUser("maayan", "maayan-old@example.com");
    await prisma.session.create({
      data: {
        id: randomUUID(),
        token: randomUUID(),
        userId: old.id,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const dor = await createUser("dor", "dor@example.com");

    const result = await assignConfigKey({ email: "Maayan@Example.com" });
    expect(result).toMatchObject({ data: { configKey: "maayan" } });
    expect(await prisma.user.findUnique({ where: { id: old.id } })).toBeNull();
    expect(await prisma.session.count()).toBe(0);
    expect(await prisma.user.findUnique({ where: { id: dor.id } })).not.toBeNull();

    // The new account can now take the key.
    await expect(createUser("maayan", "maayan@example.com")).resolves.toBeTruthy();
  });

  it("keeps the user that already has the allowed email", async () => {
    const maayan = await createUser("maayan", "maayan@example.com");
    await assignConfigKey({ email: "maayan@example.com" });
    expect(await prisma.user.findUnique({ where: { id: maayan.id } })).not.toBeNull();
  });
});

describe("rejectOrRebindSessionUser", () => {
  it("allows a session for an allowed user", async () => {
    const dor = await createUser("dor", "dor@example.com");
    expect(await rejectOrRebindSessionUser({ userId: dor.id })).toBeUndefined();
  });

  it("refuses a session once the user's email is no longer allowed", async () => {
    const old = await createUser("dor", "old-address@example.com");
    expect(await rejectOrRebindSessionUser({ userId: old.id })).toBe(false);
  });

  it("refuses a session for a user that does not exist", async () => {
    expect(await rejectOrRebindSessionUser({ userId: randomUUID() })).toBe(false);
  });

  /** A live session for a user, as an earlier sign-in left it. */
  function createSession(userId: string) {
    return prisma.session.create({
      data: {
        id: randomUUID(),
        token: randomUUID(),
        userId,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
  }

  it("leaves a binding that already matches, with its other sessions", async () => {
    const dor = await createUser("dor", "dor@example.com");
    await createSession(dor.id);
    expect(await rejectOrRebindSessionUser({ userId: dor.id })).toBeUndefined();
    expect(await prisma.user.findUniqueOrThrow({ where: { id: dor.id } })).toMatchObject({
      configKey: "dor",
    });
    expect(await prisma.session.count({ where: { userId: dor.id } })).toBe(1);
  });

  it("rebinds a returning account whose email now belongs to the other member", async () => {
    // The two env emails were swapped: dor@example.com is now Maayan's allowed email.
    vi.stubEnv("USER_EMAIL_DOR", "maayan@example.com");
    vi.stubEnv("USER_EMAIL_MAAYAN", "dor@example.com");
    try {
      const first = await createUser("dor", "dor@example.com");
      const second = await createUser("maayan", "maayan@example.com");
      await createSession(first.id);
      await createSession(second.id);

      // The first account signs in again.
      expect(await rejectOrRebindSessionUser({ userId: first.id })).toBeUndefined();

      // It now holds "maayan" and its old sessions are revoked. The row that held
      // "maayan" with an email that is no longer Maayan's is gone, with its session.
      expect(await prisma.user.findUniqueOrThrow({ where: { id: first.id } })).toMatchObject({
        configKey: "maayan",
      });
      expect(await prisma.user.findUnique({ where: { id: second.id } })).toBeNull();
      expect(await prisma.session.count()).toBe(0);

      // The other account, signing in next, gets a new user row with "dor".
      expect(await assignConfigKey({ email: "maayan@example.com" })).toMatchObject({
        data: { configKey: "dor" },
      });
    } finally {
      vi.stubEnv("USER_EMAIL_DOR", "dor@example.com");
      vi.stubEnv("USER_EMAIL_MAAYAN", "maayan@example.com");
    }
  });

  it("keeps the member data when an account is rebound", async () => {
    await createMembers();
    await prisma.member.update({ where: { key: "dor" }, data: { displayName: "דורי" } });
    // Bound to "maayan", but its email is Dor's allowed email.
    const user = await createUser("maayan", "dor@example.com");
    await rejectOrRebindSessionUser({ userId: user.id });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).configKey).toBe("dor");
    expect(await prisma.member.findUniqueOrThrow({ where: { key: "dor" } })).toMatchObject({
      displayName: "דורי",
    });
  });
});

describe("users table", () => {
  it("allows only one user per config key", async () => {
    await createUser("dor", "a@example.com");
    await expect(createUser("dor", "b@example.com")).rejects.toMatchObject({ code: "P2002" });
  });

  it("deletes a user's sessions together with the user", async () => {
    const user = await createUser("dor");
    await prisma.session.create({
      data: {
        id: randomUUID(),
        token: randomUUID(),
        userId: user.id,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await prisma.user.delete({ where: { id: user.id } });
    expect(await prisma.session.count()).toBe(0);
  });
});

describe("Better Auth configuration", () => {
  it("has no session without a cookie", async () => {
    const session = await auth.api.getSession({ headers: new Headers() });
    expect(session).toBeNull();
  });

  it("sends sign-in to Google with identity-only scopes and our callback URL", async () => {
    const { url } = await auth.api.signInSocial({
      body: { provider: "google", callbackURL: "/" },
    });
    const authorize = new URL(url!);

    expect(authorize.origin).toBe("https://accounts.google.com");
    expect(authorize.searchParams.get("redirect_uri")).toBe(
      `${process.env.BETTER_AUTH_URL}/api/auth/callback/google`,
    );
    expect(authorize.searchParams.get("scope")?.split(" ").sort()).toEqual([
      "email",
      "openid",
      "profile",
    ]);
    expect(authorize.searchParams.get("prompt")).toBe("select_account");
    expect(authorize.searchParams.get("state")).toBeTruthy();
  });

  it("refreshes the stored email from Google on every sign-in", () => {
    // Otherwise a changed Google email stays stale and getCurrentUser signs the user out.
    expect(auth.options.socialProviders?.google?.overrideUserInfoOnSignIn).toBe(true);
  });

  it("does not offer email/password sign-up", async () => {
    await expect(
      auth.api.signUpEmail({
        body: { email: "dor@example.com", password: "a-long-password-123", name: "Dor" },
      }),
    ).rejects.toThrow();
    expect(await prisma.user.count()).toBe(0);
  });
});

describe("the business data and the sign-in data", () => {
  it("are separate: replacing a member's user row keeps the member and its data", async () => {
    await createMembers();
    await prisma.member.update({ where: { key: "maayan" }, data: { displayName: "מעייני" } });
    await createUser("maayan", "maayan-old@example.com");

    // USER_EMAIL_MAAYAN now names another Google account, which signs in.
    await assignConfigKey({ email: "maayan@example.com" });

    expect(await prisma.user.count()).toBe(0);
    expect(await prisma.member.findUniqueOrThrow({ where: { key: "maayan" } })).toMatchObject({
      displayName: "מעייני",
    });
  });
});

describe("rate limiting", () => {
  it("counts sign-in attempts in the database, shared by every server instance", () => {
    // Only the storage is set: "enabled" is left to Better Auth's default, on in
    // production (the E2E tests check it there) and off in development and tests.
    expect(auth.options.rateLimit).toEqual({ storage: "database" });
  });
});
