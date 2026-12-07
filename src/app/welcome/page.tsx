import { Button, Container, Heading, Skeleton, Stack, Text } from "@chakra-ui/react";
import { redirect } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import {
  createPaymentMethodAction,
  finishWelcomeAction,
  renamePaymentMethodAction,
  setPaymentMethodActiveAction,
} from "@/app/(app)/settings/actions";
import { Realtime } from "@/app/(app)/realtime";
import { ConnectionNotice } from "@/components/connection/connection-notice";
import { ItemsManager } from "@/components/items-manager";
import { appConfig } from "@/config/app.config";
import { requireUser } from "@/modules/auth/current-user";
import { currentRevision } from "@/modules/data-state/revision";
import { getMemberSettings } from "@/modules/members/members";
import { listPaymentMethods } from "@/modules/payment-methods/payment-methods";

// The first-login screen (spec 7.1): add your payment methods, or skip for now. Outside
// the (app) group, whose layout sends users here; shown until they continue or skip.
export default function WelcomePage() {
  const t = useTranslations("welcome");
  return (
    <>
      {/* Saving needs a connection here too (spec 16). */}
      <ConnectionNotice />
      <Container as="main" maxW="xl" py={{ base: 8, md: 16 }}>
        <Stack gap="5">
          <Heading as="h1" size="2xl">
            {t("title")}
          </Heading>
          <Text>{t("intro")}</Text>
          <Suspense fallback={<Skeleton h="40" />}>
            <WelcomeContent />
          </Suspense>
        </Stack>
      </Container>
    </>
  );
}

async function WelcomeContent() {
  const user = await requireUser();
  const revision = await currentRevision();
  const [settings, methods, t] = await Promise.all([
    getMemberSettings(user.key),
    listPaymentMethods(user.key),
    getTranslations("welcome"),
  ]);
  if (settings.welcomed) redirect("/");
  const active = methods.filter((method) => method.isActive);

  return (
    <Stack gap="6">
      <Realtime
        revision={revision}
        pusherKey={process.env.NEXT_PUBLIC_PUSHER_KEY || null}
        pusherCluster={process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "eu"}
      />
      <ItemsManager
        items={active}
        ns="settings.paymentMethods"
        maxLength={appConfig.limits.paymentMethodNameMaxLength}
        create={createPaymentMethodAction}
        rename={renamePaymentMethodAction}
        setActive={setPaymentMethodActiveAction}
      />
      <form action={finishWelcomeAction}>
        <Button
          type="submit"
          size="lg"
          w={{ base: "full", sm: "auto" }}
          {...(active.length > 0
            ? { bg: "brand", color: "white", _hover: { bg: "brandHover" } }
            : { variant: "outline" })}
        >
          {t(active.length > 0 ? "done" : "skip")}
        </Button>
      </form>
    </Stack>
  );
}
