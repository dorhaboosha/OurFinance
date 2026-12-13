import { Box, Center, Spinner } from "@chakra-ui/react";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { ConnectionNotice } from "@/components/connection/connection-notice";
import { requireUser } from "@/modules/auth/current-user";
import { currentRevision } from "@/modules/data-state/revision";
import { getPartner, needsWelcome } from "@/modules/members/members";
import { countUnread } from "@/modules/notifications/notifications";
import { AppHeader } from "./app-header";
import { AppNav } from "./app-nav";
import { Realtime } from "./realtime";

// Every page in the (app) group requires a signed-in user, who has been past the
// first-login screen for payment methods (spec 7.1).
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <Center minH="100vh">
          <Spinner size="lg" />
        </Center>
      }
    >
      <SignedIn>{children}</SignedIn>
    </Suspense>
  );
}

// Reads the session (request-time data), so it renders behind the Suspense boundary.
// Children render only after the check passes; without a session requireUser redirects.
async function SignedIn({ children }: { children: ReactNode }) {
  const user = await requireUser();
  if (await needsWelcome(user.key)) redirect("/welcome");
  // The revision first: data loaded after it is at least as new, so a later event is
  // never taken for one already shown (spec 15.1).
  const revision = await currentRevision();
  const [partner, unreadNotifications, t] = await Promise.all([
    getPartner(user.key),
    countUnread(user.key),
    getTranslations("nav"),
  ]);

  return (
    // The sides are kept clear of a notch by the root layout's body. In the app added to an
    // iPhone's home screen, iOS softly blurs the area just below the status bar: room above
    // the header keeps it out of the blur. Padding, not the header's margin: a margin
    // passes through to the body, whose minimum height is the screen's (Chakra), so even a
    // short page scrolled by it, taking the header into the blur.
    <Box css={{ "@media (display-mode: standalone)": { paddingTop: "1rem" } }}>
      <Realtime
        revision={revision}
        pusherKey={process.env.NEXT_PUBLIC_PUSHER_KEY || null}
        pusherCluster={process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "eu"}
      />
      <AppHeader unreadNotifications={unreadNotifications} />
      <ConnectionNotice />
      <AppNav
        labels={{
          label: t("label"),
          full: {
            personal: t("personal"),
            partner: t("partner", { name: partner.displayName }),
            shared: t("shared"),
            transactions: t("transactions"),
          },
          short: {
            personal: t("short.personal"),
            partner: partner.displayName,
            shared: t("short.shared"),
            transactions: t("short.transactions"),
          },
        }}
      />
      {/* On phones, room at the bottom for the fixed navigation bar and, on an iPhone,
          the home indicator under it. */}
      <Box pb={{ base: "calc(5rem + env(safe-area-inset-bottom))", md: "0" }}>{children}</Box>
    </Box>
  );
}
