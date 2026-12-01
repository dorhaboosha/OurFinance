import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, requireUser } from "@/modules/auth/current-user";
import { createMembers, createUser, resetDatabase } from "./helpers";

// next/headers and next/navigation only work inside a Next.js request.
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

vi.stubEnv("USER_EMAIL_DOR", "dor@example.com");
vi.stubEnv("USER_EMAIL_MAAYAN", "maayan@example.com");

/** Makes Better Auth report the given user as signed in. */
function signIn(user: Awaited<ReturnType<typeof createUser>>) {
  vi.spyOn(auth.api, "getSession").mockResolvedValue({
    user,
    session: { id: randomUUID(), userId: user.id, token: "t", expiresAt: new Date() },
  } as never);
}

beforeEach(async () => {
  await resetDatabase();
  await createMembers();
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

describe("getCurrentUser", () => {
  it("returns null without a session", async () => {
    expect(await getCurrentUser()).toBeNull();
  });

  it("returns the member, with the default display name from app.config.ts", async () => {
    signIn(await createUser("maayan"));
    expect(await getCurrentUser()).toEqual({ key: "maayan", displayName: "מעיין" });
  });

  it("uses the display name saved in the database, when there is one", async () => {
    await prisma.member.update({ where: { key: "dor" }, data: { displayName: "דורי" } });
    signIn(await createUser("dor"));
    expect(await getCurrentUser()).toEqual({ key: "dor", displayName: "דורי" });
  });

  it("signs out a user whose email was removed from the allowlist", async () => {
    signIn(await createUser("dor", "dor@example.com"));
    vi.stubEnv("USER_EMAIL_DOR", "new-address@example.com");
    try {
      expect(await getCurrentUser()).toBeNull();
    } finally {
      vi.stubEnv("USER_EMAIL_DOR", "dor@example.com");
    }
  });

  it("signs out a user whose email now belongs to the other member", async () => {
    signIn(await createUser("maayan", "dor@example.com"));
    expect(await getCurrentUser()).toBeNull();
  });

  it("treats a user that is not in app.config.ts as signed out", async () => {
    signIn(await createUser("someone", "dor@example.com"));
    expect(await getCurrentUser()).toBeNull();
  });

  it("fails loudly when the member row is missing (the seed didn't run)", async () => {
    await resetDatabase();
    signIn(await createUser("dor"));
    await expect(getCurrentUser()).rejects.toThrow(/db:seed/);
  });

  it("returns no email, user id or Google data", async () => {
    signIn(await createUser("dor"));
    expect(Object.keys((await getCurrentUser())!).sort()).toEqual(["displayName", "key"]);
  });
});

describe("requireUser", () => {
  it("redirects to /login without a session", async () => {
    await expect(requireUser()).rejects.toThrow("REDIRECT:/login");
  });

  it("returns the member when signed in", async () => {
    signIn(await createUser("dor"));
    expect((await requireUser()).key).toBe("dor");
  });
});
