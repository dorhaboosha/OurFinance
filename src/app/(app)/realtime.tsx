"use client";

import { useRouter } from "next/navigation";
import Pusher from "pusher-js";
import { useEffect, useRef, useTransition } from "react";
import {
  connectionState,
  reportRequest,
  subscribeToConnection,
} from "@/components/connection/connection-state";
import { createRefresher, retryDelay } from "@/components/connection/refresher";
import {
  DATA_CHANGED_EVENT,
  REALTIME_AUTH_ENDPOINT,
  REALTIME_CHANNEL,
  newRevision,
} from "@/modules/realtime/channel";

type Props = {
  /** The revision this page was rendered at. */
  revision: number;
  /** Null: real-time is off (tests, CI); reloading on return still works. */
  pusherKey: string | null;
  pusherCluster: string;
};

/** Whether the server answers. Offline, it isn't asked: that would only fail. */
async function serverAnswers(): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    const response = await fetch("/api/health", {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Keeps every signed-in screen current (spec 15): on "data changed" from the other
 * member's screen, and when coming back to the app (visible again, back online, listening
 * again), it reloads the page's data from the server. Screens keep open forms and what was
 * typed: a reload only brings them newer data. While the server can't be reached, it
 * tries again (spec 16), and the notice under the header says so.
 */
export function Realtime({ revision, pusherKey, pusherCluster }: Props) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const known = useRef(revision);

  useEffect(() => {
    known.current = Math.max(known.current, revision);
  }, [revision]);

  useEffect(() => {
    const refresher = createRefresher({
      check: serverAnswers,
      reload: () => startTransition(() => router.refresh()),
      report: reportRequest,
      isVisible: () => document.visibilityState === "visible",
    });

    // Coming back: the app was in the background, or offline, and may have missed events.
    const onVisibility = () =>
      document.visibilityState === "visible" ? refresher.refresh() : refresher.hidden();
    // Offline: what is shown may be out of date until a load works again.
    const onOffline = () => reportRequest(false);
    // A request failed (here, or anywhere in the app): try again until one works.
    const onConnection = () => {
      if (connectionState() !== "connected") refresher.failed();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", refresher.refresh);
    window.addEventListener("offline", onOffline);
    const unsubscribe = subscribeToConnection(onConnection);
    if (connectionState() !== "connected") refresher.failed();

    // The other member's changes, as they happen.
    let pusher: Pusher | null = null;
    let resubscribe: ReturnType<typeof setTimeout> | null = null;
    if (pusherKey) {
      const client = new Pusher(pusherKey, {
        cluster: pusherCluster,
        channelAuthorization: { endpoint: REALTIME_AUTH_ENDPOINT, transport: "ajax" },
      });
      pusher = client;
      const channel = client.subscribe(REALTIME_CHANNEL);
      // The permission check failed (the server was down, or the session is gone): Pusher
      // doesn't ask again on its own while the connection stays up. Ask again after the
      // same growing delays. Signed out for good, the next reload goes to the login page.
      let authFailures = 0;
      channel.bind("pusher:subscription_error", () => {
        authFailures++;
        if (resubscribe !== null) clearTimeout(resubscribe);
        resubscribe = setTimeout(() => {
          resubscribe = null;
          // Disconnected: Pusher subscribes again itself when it reconnects.
          if (client.connection.state === "connected") channel.subscribe();
        }, retryDelay(authFailures));
      });
      channel.bind("pusher:subscription_succeeded", () => {
        authFailures = 0;
      });
      channel.bind(DATA_CHANGED_EVENT, (payload: unknown) => {
        const eventRevision = newRevision(payload, known.current);
        // The member's own, or already seen: the screen has it (spec 15.1).
        if (eventRevision === null) return;
        known.current = eventRevision;
        refresher.refresh();
      });
      // Listening from now on, first and after every reconnect. Changes made before it
      // (since the page loaded, or while disconnected) sent no event here: load them.
      channel.bind("pusher:subscription_succeeded", refresher.refresh);
    }

    return () => {
      refresher.stop();
      if (resubscribe !== null) clearTimeout(resubscribe);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", refresher.refresh);
      window.removeEventListener("offline", onOffline);
      unsubscribe();
      pusher?.disconnect();
    };
  }, [router, pusherKey, pusherCluster]);

  return null;
}
