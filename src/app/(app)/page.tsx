import { Container, Grid, Heading, HStack, Skeleton, Stack, Text } from "@chakra-ui/react";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { MonthsChart } from "@/components/charts/months-chart";
import { Breakdown } from "@/components/overview/breakdown";
import { MonthPicker } from "@/components/overview/month-picker";
import { SumCard } from "@/components/overview/sum-card";
import { AddTransactionButton } from "@/components/transactions/add-transaction-button";
import { localDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { datesOf, monthOf } from "@/lib/months";
import { requireUser } from "@/modules/auth/current-user";
import { parseMonth } from "@/modules/overview/month";
import { getBreakdowns, getMonthSums } from "@/modules/overview/overview";
import { listHref } from "@/modules/transactions/list-query";
import { getFormOptions } from "@/modules/transactions/transactions";

// The personal overview (spec 9), the main screen after signing in.
export default function PersonalOverviewPage({ searchParams }: PageProps<"/">) {
  const t = useTranslations("pages");
  return (
    <Container as="main" maxW="4xl" py={{ base: 6, md: 10 }}>
      <Stack gap="5">
        <HStack justify="space-between" wrap="wrap" gap="3">
          <Heading as="h1" size="2xl">
            {t("personal")}
          </Heading>
          <Suspense fallback={<Skeleton h="11" w="40" />}>
            <AddTransaction />
          </Suspense>
        </HStack>
        <Suspense fallback={<Skeleton h="80" />}>
          {searchParams.then((params) => (
            <Overview month={params.month} />
          ))}
        </Suspense>
      </Stack>
    </Container>
  );
}

async function AddTransaction() {
  const user = await requireUser();
  return <AddTransactionButton options={await getFormOptions(user.key)} />;
}

async function Overview({ month: param }: { month: string | string[] | undefined }) {
  const user = await requireUser();
  const current = monthOf(localDate());
  const month = parseMonth(param, current);
  const mine = { paidBy: user.key };
  const [t, { INCOME: income, EXPENSE: expenses }, months] = await Promise.all([
    getTranslations("overview"),
    getBreakdowns(mine, month),
    getMonthSums(mine, current),
  ]);
  // What came in less what went out: not a bank balance, nor a debt (spec 9.2).
  const difference = income.total - expenses.total;
  const hrefOf = (category: string) => listHref({ category, ...datesOf(month) });

  return (
    <MonthPicker month={month} current={current}>
      <Stack gap="8">
        <Grid as="dl" templateColumns={{ base: "1fr 1fr", md: "repeat(3, 1fr)" }} gap="3">
          <SumCard label={t("income")} agorot={income.total} />
          <SumCard label={t("expenses")} agorot={expenses.total}>
            <Text>{t("personalPart", { sum: formatMoney(expenses.total - expenses.shared) })}</Text>
            <Text>{t("sharedPart", { sum: formatMoney(expenses.shared) })}</Text>
          </SumCard>
          <SumCard
            label={t("difference")}
            agorot={difference}
            gridColumn={{ base: "span 2", md: "auto" }}
          >
            {difference !== 0 && <Text>{t(difference > 0 ? "moreIncome" : "moreExpenses")}</Text>}
          </SumCard>
        </Grid>
        {income.total + expenses.total === 0 ? (
          <Text color="fg.muted">{t("empty")}</Text>
        ) : (
          <Grid
            templateColumns={{ base: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" }}
            gap="8"
          >
            <Breakdown
              title={t("expensesByCategory")}
              breakdown={expenses}
              empty={t("noExpenses")}
              hrefOf={hrefOf}
            />
            <Breakdown
              title={t("incomeByCategory")}
              breakdown={income}
              empty={t("noIncome")}
              hrefOf={hrefOf}
            />
          </Grid>
        )}
        <MonthsChart title={t("chart")} months={months} series={["income", "expenses"]} />
      </Stack>
    </MonthPicker>
  );
}
