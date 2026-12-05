import { Container, Grid, Heading, Skeleton, Stack, Text } from "@chakra-ui/react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { MonthsChart } from "@/components/charts/months-chart";
import { Breakdown } from "@/components/overview/breakdown";
import { MonthPicker } from "@/components/overview/month-picker";
import { localDate } from "@/lib/dates";
import { monthOf } from "@/lib/months";
import { requireUser } from "@/modules/auth/current-user";
import { getMemberSettings, getPartner } from "@/modules/members/members";
import { parseMonth } from "@/modules/overview/month";
import { getBreakdowns, getMonthSums } from "@/modules/overview/overview";

// The partner's overview (spec 10), titled with their display name: sums only, with no way
// from them to a transaction.
export default function PartnerOverviewPage({ searchParams }: PageProps<"/partner">) {
  return (
    <Container as="main" maxW="4xl" py={{ base: 6, md: 10 }}>
      <Stack gap="5">
        <Heading as="h1" size="2xl">
          <Suspense fallback={<Skeleton as="span" display="inline-block" h="8" w="48" />}>
            <PartnerTitle />
          </Suspense>
        </Heading>
        <Suspense fallback={<Skeleton h="80" />}>
          {searchParams.then((params) => (
            <Overview month={params.month} />
          ))}
        </Suspense>
      </Stack>
    </Container>
  );
}

// Reads the session, so it streams in behind its own Suspense boundary.
async function PartnerTitle() {
  const user = await requireUser();
  const [partner, t] = await Promise.all([getPartner(user.key), getTranslations("pages")]);
  return t("partner", { name: partner.displayName });
}

async function Overview({ month: param }: { month: string | string[] | undefined }) {
  const user = await requireUser();
  const partner = await getPartner(user.key);
  const current = monthOf(localDate());
  const month = parseMonth(param, current);
  const theirs = { paidBy: partner.key };
  const [t, { welcomed }, { INCOME: income, EXPENSE: expenses }, months] = await Promise.all([
    getTranslations("overview"),
    getMemberSettings(partner.key),
    getBreakdowns(theirs, month),
    getMonthSums(theirs, current),
  ]);

  return (
    <MonthPicker month={month} current={current}>
      <Stack gap="8">
        {income.total + expenses.total === 0 ? (
          <Text color="fg.muted">
            {welcomed ? t("partnerEmpty") : t("partnerNotYet", { name: partner.displayName })}
          </Text>
        ) : (
          <Grid
            templateColumns={{ base: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" }}
            gap="8"
          >
            <Breakdown
              title={t("expensesByCategory")}
              breakdown={expenses}
              empty={t("noExpenses")}
            />
            <Breakdown title={t("incomeByCategory")} breakdown={income} empty={t("noIncome")} />
          </Grid>
        )}
        <MonthsChart title={t("chart")} months={months} series={["income", "expenses"]} />
      </Stack>
    </MonthPicker>
  );
}
