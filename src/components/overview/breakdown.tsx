import { Box, Flex, Heading, Link, Stack, Text } from "@chakra-ui/react";
import NextLink from "next/link";
import { formatMoney } from "@/lib/money";
import type { Breakdown as BreakdownData } from "@/modules/overview/overview";

// Isolated, so the sign stays on the number's left.
const UNDER_ONE_PERCENT = "\u2066<1%\u2069";

type Props = {
  title: string;
  breakdown: BreakdownData;
  /** Shown when there are none. */
  empty: string;
  /** Where a category leads. Without it they aren't links: the partner's (spec 10). */
  hrefOf?: (categoryId: string) => string;
};

/** A month's sums by category, the largest first, each with its part of the total (spec 9.1). */
export function Breakdown({ title, breakdown, empty, hrefOf }: Props) {
  const row = { display: "flex", w: "full", px: "4", py: "3", minH: "11" };
  return (
    <Stack as="section" gap="3" minW="0">
      <Heading as="h2" size="lg">
        {title}
      </Heading>
      {breakdown.categories.length === 0 ? (
        <Text color="fg.muted">{empty}</Text>
      ) : (
        <Box as="ul" listStyleType="none" borderWidth="1px" borderRadius="md">
          {breakdown.categories.map(({ id, name, amountAgorot }) => {
            const percent = Math.round((amountAgorot / breakdown.total) * 100);
            const content = (
              <>
                <Text as="span" flex="1" minW="0" textAlign="start" wordBreak="break-word">
                  {name}
                </Text>
                <Text as="span" fontWeight="semibold" whiteSpace="nowrap" ms="4">
                  {formatMoney(amountAgorot)}
                </Text>
                <Text as="span" color="fg.muted" w="14" textAlign="end" whiteSpace="nowrap">
                  {percent === 0 ? UNDER_ONE_PERCENT : `${percent}%`}
                </Text>
              </>
            );
            return (
              <Box as="li" key={id} borderBottomWidth="1px" _last={{ borderBottomWidth: "0" }}>
                {hrefOf ? (
                  <Link
                    asChild
                    {...row}
                    textDecoration="none"
                    _hover={{ bg: "bg.muted", textDecoration: "none" }}
                  >
                    <NextLink href={hrefOf(id)}>{content}</NextLink>
                  </Link>
                ) : (
                  <Flex {...row}>{content}</Flex>
                )}
              </Box>
            );
          })}
        </Box>
      )}
    </Stack>
  );
}
