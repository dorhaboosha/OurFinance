import { Container, Heading, Stack, Text } from "@chakra-ui/react";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/modules/auth/current-user";
import { SignOutButton } from "./sign-out-button";

// A placeholder until the personal overview (Phase 7) takes its place. Sign out moves to
// the settings in Phase 4.
export default async function HomePage() {
  const user = await requireUser();
  const t = await getTranslations("home");
  return (
    <Container as="main" maxW="2xl" py="16">
      <Stack gap="4" align="start">
        <Heading as="h1" size="3xl" color="brand">
          {t("title")}
        </Heading>
        <Text fontSize="lg">{t("greeting", { name: user.displayName })}</Text>
        <Text>{t("comingSoon")}</Text>
        <SignOutButton label={t("signOut")} />
      </Stack>
    </Container>
  );
}
