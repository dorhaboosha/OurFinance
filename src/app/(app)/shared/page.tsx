import { Box, Container, Heading, Skeleton, Stack } from "@chakra-ui/react";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { MonthsChart } from "@/components/charts/months-chart";
import { Breakdown } from "@/components/overview/breakdown";
import { MonthPicker } from "@/components/overview/month-picker";
import { SumCard } from "@/components/overview/sum-card";
import { localDate } from "@/lib/dates";
import { datesOf, monthOf } from "@/lib/months";
import { requireUser } from "@/modules/auth/current-user";
import { parseMonth } from "@/modules/overview/month";
import { getBreakdowns, getMonthSums } from "@/modules/overview/overview";
import { listHref } from "@/modules/transactions/list-query";

// The shared overview (spec 11): everything shared, never by who paid or received.
export default function SharedOverviewPage({ searchParams }: PageProps<"/shared">) {
  const t = useTranslations("pages");
  return (
    <Container as="main" maxW="4xl" py={{ base: 6, md: 10 }}>
      <Stack gap="5">
        <Heading as="h1" size="2xl">
          {t("shared")}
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

async function Overview({ month: param }: { month: string | string[] | undefined }) {
  await requireUser();
  const current = monthOf(localDate());
  const month = parseMonth(param, current);
  const [t, { INCOME: income, EXPENSE: expenses }, months] = await Promise.all([
    getTranslations("sharedOverview"),
    getBreakdowns("shared", month),
    getMonthSums("shared", current),
  ]);
  const hrefOf = (category: string) => listHref({ tab: "shared", category, ...datesOf(month) });
  // Shared incomes are rare: only when there are any (spec 11.2).
  const hasIncome = income.total > 0 || months.some((sums) => sums.income > 0);

  return (
    <MonthPicker month={month} current={current}>
      <Stack gap="8">
        <Box as="dl">
          <SumCard label={t("expenses")} agorot={expenses.total} />
        </Box>
        <Breakdown
          title={t("expensesByCategory")}
          breakdown={expenses}
          empty={t("noExpenses")}
          hrefOf={hrefOf}
        />
        <MonthsChart title={t("expensesChart")} months={months} series={["expenses"]} />
        {hasIncome && (
          <>
            <Box as="dl">
              <SumCard label={t("income")} agorot={income.total} />
            </Box>
            <Breakdown
              title={t("incomeByCategory")}
              breakdown={income}
              empty={t("noIncome")}
              hrefOf={hrefOf}
            />
            <MonthsChart title={t("incomeChart")} months={months} series={["income"]} />
          </>
        )}
      </Stack>
    </MonthPicker>
  );
}
