import { Container, Heading, Skeleton, Stack, Text } from "@chakra-ui/react";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { AddTransactionButton } from "@/components/transactions/add-transaction-button";
import { requireUser } from "@/modules/auth/current-user";
import { getFormOptions } from "@/modules/transactions/transactions";

// The personal overview (spec 9), the main screen after signing in. The sums and the
// chart are built in Phase 7.
export default function PersonalOverviewPage() {
  const t = useTranslations("pages");
  return (
    <Container as="main" maxW="4xl" py={{ base: 6, md: 10 }}>
      <Stack gap="5">
        <Heading as="h1" size="2xl">
          {t("personal")}
        </Heading>
        <Suspense fallback={<Skeleton h="11" w="40" />}>
          <AddTransaction />
        </Suspense>
        <Text color="fg.muted">{t("overviewComingSoon")}</Text>
      </Stack>
    </Container>
  );
}

async function AddTransaction() {
  const user = await requireUser();
  return <AddTransactionButton options={await getFormOptions(user.key)} />;
}
