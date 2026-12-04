"use client";

import { Chart, useChart } from "@chakra-ui/charts";
import {
  Box,
  Button,
  Heading,
  HStack,
  Stack,
  Table,
  Text,
  useBreakpointValue,
} from "@chakra-ui/react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { appConfig } from "@/config/app.config";
import { formatMoney } from "@/lib/money";
import { formatMonth, formatMonthShort } from "@/lib/months";
import type { MonthSums } from "@/modules/overview/overview";
import { axisTicks } from "./axis";

type Series = "income" | "expenses";

// Checked for color blindness: the two stay apart, and 3:1 on white.
const COLORS: Record<Series, string> = { income: "teal.600", expenses: "brand" };

// Twelve months are too dense for a phone: half of them at a time.
const PHONE_MONTHS = 6;

type Props = {
  title: string;
  /** The oldest first. */
  months: MonthSums[];
  /** In reading order. */
  series: Series[];
};

/**
 * Sums by month, as grouped bars (spec 17.2). Every chart is this one: Recharts doesn't
 * know about right to left, so the drawing is left to right with its axes turned around,
 * and the text around it is ours. The same numbers are in a table, for a keyboard or a
 * screen reader, which the drawing is hidden from.
 */
export function MonthsChart({ title, months, series }: Props) {
  const t = useTranslations("chart");
  const [earlier, setEarlier] = useState(false);
  const wide = useBreakpointValue({ base: false, md: true });
  const chart = useChart({ data: months });

  // The scale is of all the months, so the halves compare.
  const max = Math.max(...months.flatMap((sums) => series.map((name) => sums[name])));
  const ticks = axisTicks(max);
  const shown = wide
    ? months
    : earlier
      ? months.slice(0, -PHONE_MONTHS)
      : months.slice(-PHONE_MONTHS);

  return (
    <Stack as="section" gap="3">
      <Heading as="h2" size="lg">
        {title}
      </Heading>
      {max === 0 ? (
        <Text color="fg.muted">{t("empty")}</Text>
      ) : (
        <>
          <HStack justify="space-between" gap="4" minH={{ base: "11", md: "0" }}>
            {/* One series is what the title says. */}
            <HStack gap="4">
              {series.length > 1 &&
                series.map((name) => (
                  <HStack key={name} gap="1.5">
                    <Box boxSize="3" borderRadius="sm" bg={COLORS[name]} />
                    <Text>{t(name)}</Text>
                  </HStack>
                ))}
            </HStack>
            <Button
              display={{ base: "flex", md: "none" }}
              variant="outline"
              size="lg"
              onClick={() => setEarlier(!earlier)}
            >
              {t(earlier ? "later" : "earlier")}
            </Button>
          </HStack>

          <Chart.Root chart={chart} aspectRatio="auto" h="64" dir="ltr" aria-hidden>
            <BarChart
              data={shown}
              responsive
              accessibilityLayer={false}
              barGap={2}
              barCategoryGap="20%"
              margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
            >
              <CartesianGrid vertical={false} stroke={chart.color("border")} />
              <XAxis
                dataKey="month"
                reversed
                interval={0}
                tickLine={false}
                stroke={chart.color("border")}
                tickFormatter={formatMonthShort}
              />
              <YAxis
                orientation="right"
                ticks={ticks}
                domain={[0, ticks[ticks.length - 1]]}
                width="auto"
                axisLine={false}
                tickLine={false}
                tickFormatter={(value: number) => formatMoney(value)}
              />
              <Tooltip
                isAnimationActive={false}
                cursor={{ fill: chart.color("bg.muted") }}
                content={({ active, payload }) =>
                  active && payload?.length ? (
                    <MonthTooltip sums={payload[0].payload as MonthSums} series={series} />
                  ) : null
                }
              />
              {/* Drawn left to right, so the first to read is the last. */}
              {series.toReversed().map((name) => (
                <Bar
                  key={name}
                  dataKey={name}
                  fill={chart.color(COLORS[name])}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          </Chart.Root>

          <Box as="details" borderWidth="1px" borderRadius="md">
            <Box as="summary" cursor="pointer" px="4" py="3" fontWeight="medium">
              {t("table")}
            </Box>
            <Table.Root size="sm" aria-label={title}>
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeader>{t("month")}</Table.ColumnHeader>
                  {series.map((name) => (
                    <Table.ColumnHeader key={name}>{t(name)}</Table.ColumnHeader>
                  ))}
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {months.toReversed().map((sums) => (
                  <Table.Row key={sums.month}>
                    <Table.Cell>{formatMonth(sums.month)}</Table.Cell>
                    {series.map((name) => (
                      <Table.Cell key={name}>{formatMoney(sums[name])}</Table.Cell>
                    ))}
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Root>
          </Box>
        </>
      )}
    </Stack>
  );
}

function MonthTooltip({ sums, series }: { sums: MonthSums; series: Series[] }) {
  const t = useTranslations("chart");
  return (
    <Stack
      dir={appConfig.direction}
      gap="1"
      bg="bg.panel"
      borderRadius="md"
      shadow="md"
      px="3"
      py="2"
      fontSize="sm"
    >
      <Text fontWeight="medium">{formatMonth(sums.month)}</Text>
      {series.map((name) => (
        <HStack key={name} gap="2">
          <Box w="3" h="0.5" bg={COLORS[name]} />
          <Text color="fg.muted">{t(name)}</Text>
          <Text fontWeight="semibold" ms="auto">
            {formatMoney(sums[name])}
          </Text>
        </HStack>
      ))}
    </Stack>
  );
}
