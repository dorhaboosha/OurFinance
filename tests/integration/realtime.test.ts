import { createHmac } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { DATA_CHANGED_EVENT, REALTIME_CHANNEL } from "@/modules/realtime/channel";
import { resetDatabase } from "./helpers";

// Real-time updates (spec 15.1). Pusher is never called for real: trigger is recorded.
// after() keeps its work, which a test runs when the response would be done.
const triggered: unknown[][] = [];
vi.mock("pusher", async (importOriginal) => {
  const Real = ((await importOriginal()) as { default: typeof import("pusher") }).default;
  class FakePusher extends Real {
    override async trigger(...args: unknown[]) {
      triggered.push(args);
      return {} as never;
    }
  }
  return { default: FakePusher };
});
const afterCallbacks: (() => Promise<unknown>)[] = [];
vi.mock("next/server", () => ({
  after: (callback: () => Promise<unknown>) => afterCallbacks.push(callback),
}));

/** The response is done: runs the work after() kept. */
async function finishResponse() {
  await Promise.all(afterCallbacks.map((callback) => callback()));
}

const user = { key: "dor", displayName: "דור" };
const SOCKET = "1234.5678";

function setPusherEnv(values: Record<string, string>) {
  for (const name of ["PUSHER_APP_ID", "PUSHER_KEY", "PUSHER_SECRET", "PUSHER_CLUSTER"]) {
    vi.stubEnv(name, values[name] ?? "");
  }
}

/** The module fresh, so it reads the environment set for the test. */
async function realtime() {
  vi.resetModules();
  return import("@/modules/realtime/server");
}

beforeEach(async () => {
  triggered.length = 0;
  afterCallbacks.length = 0;
  await resetDatabase();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

describe("authorizeChannel", () => {
  beforeEach(() => setPusherEnv({ PUSHER_KEY: "key", PUSHER_SECRET: "secret" }));

  it("signs the app's channel for a signed-in member", async () => {
    const { authorizeChannel } = await realtime();
    const result = authorizeChannel(user, SOCKET, REALTIME_CHANNEL);
    const signature = createHmac("sha256", "secret")
      .update(`${SOCKET}:${REALTIME_CHANNEL}`)
      .digest("hex");
    expect(result).toEqual({ status: 200, body: { auth: `key:${signature}` } });
  });

  it("refuses a signed-out caller, another channel, or a bad socket id", async () => {
    const { authorizeChannel } = await realtime();
    expect(authorizeChannel(null, SOCKET, REALTIME_CHANNEL).status).toBe(403);
    expect(authorizeChannel(user, SOCKET, "private-other").status).toBe(403);
    expect(authorizeChannel(user, SOCKET, "presence-ourfinance").status).toBe(403);
    expect(authorizeChannel(user, "nope", REALTIME_CHANNEL).status).toBe(400);
    expect(authorizeChannel(user, undefined, REALTIME_CHANNEL).status).toBe(400);
  });

  it("says so when real-time isn't configured", async () => {
    setPusherEnv({});
    const { authorizeChannel } = await realtime();
    expect(authorizeChannel(user, SOCKET, REALTIME_CHANNEL).status).toBe(503);
  });
});

describe("notifyDataChanged", () => {
  it("sends only the current revision on the app's channel, after the response", async () => {
    setPusherEnv({
      PUSHER_APP_ID: "1",
      PUSHER_KEY: "key",
      PUSHER_SECRET: "secret",
      PUSHER_CLUSTER: "eu",
    });
    await prisma.dataState.create({ data: { id: 1, revision: 41 } });
    const { notifyDataChanged } = await realtime();

    notifyDataChanged();
    expect(triggered).toEqual([]); // Not yet: the response comes first.
    await finishResponse();
    expect(triggered).toEqual([[REALTIME_CHANNEL, DATA_CHANGED_EVENT, { revision: 41 }]]);
  });

  it("sends nothing when Pusher isn't configured (tests, CI)", async () => {
    setPusherEnv({ PUSHER_KEY: "key", PUSHER_SECRET: "secret" });
    const { notifyDataChanged } = await realtime();
    notifyDataChanged();
    expect(afterCallbacks).toHaveLength(0);
    await finishResponse();
    expect(triggered).toEqual([]);
  });

  it("only logs a failure to send: the change is saved anyway", async () => {
    setPusherEnv({
      PUSHER_APP_ID: "1",
      PUSHER_KEY: "key",
      PUSHER_SECRET: "secret",
      PUSHER_CLUSTER: "eu",
    });
    const { notifyDataChanged } = await realtime();
    const { default: Pusher } = await import("pusher");
    vi.spyOn(Pusher.prototype, "trigger").mockRejectedValue(new Error("down"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    notifyDataChanged();
    // Doesn't throw: there's nothing to undo.
    await finishResponse();
    expect(logged).toHaveBeenCalledWith("Couldn't send the real-time event", expect.any(Error));
  });
});
