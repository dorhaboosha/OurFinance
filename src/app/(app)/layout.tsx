import { Box, Center, Spinner } from "@chakra-ui/react";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { requireUser } from "@/modules/auth/current-user";
import { getPartner, needsWelcome } from "@/modules/members/members";
import { countUnread } from "@/modules/notifications/notifications";
import { AppHeader } from "./app-header";
import { AppNav } from "./app-nav";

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
  const [partner, unreadNotifications, t] = await Promise.all([
    getPartner(user.key),
    countUnread(user.key),
    getTranslations("nav"),
  ]);

  return (
    // Clear of a notch when the phone is held sideways (viewport-fit=cover).
    <Box
      minH="100vh"
      css={{
        paddingLeft: "env(safe-area-inset-left)",
        paddingRight: "env(safe-area-inset-right)",
      }}
    >
      <AppHeader unreadNotifications={unreadNotifications} />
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
