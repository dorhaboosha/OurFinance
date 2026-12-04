import {
  Badge,
  Box,
  Container,
  Heading,
  HStack,
  Link,
  Skeleton,
  Stack,
  Text,
} from "@chakra-ui/react";
import NextLink from "next/link";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ListControls } from "@/components/transactions/list-controls";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { requireUser } from "@/modules/auth/current-user";
import { getFilterOptions, listTransactions } from "@/modules/transactions/list";
import { type ListQuery, isFiltered, parseListQuery } from "@/modules/transactions/list-query";
import type { TransactionView } from "@/modules/transactions/types";

// All transactions (spec 12). The address says what to show: see list-query.ts.
export default function TransactionsPage({ searchParams }: PageProps<"/transactions">) {
  const t = useTranslations("pages");
  return (
    <Container as="main" maxW="4xl" py={{ base: 6, md: 10 }}>
      <Stack gap="5">
        <Heading as="h1" size="2xl">
          {t("transactions")}
        </Heading>
        <Suspense fallback={<Skeleton h="80" />}>
          {searchParams.then((params) => (
            <Transactions query={parseListQuery(params)} />
          ))}
        </Suspense>
      </Stack>
    </Container>
  );
}

async function Transactions({ query }: { query: ListQuery }) {
  const user = await requireUser();
  const [t, options, { transactions, more }] = await Promise.all([
    getTranslations("transactionList"),
    getFilterOptions(user.key),
    listTransactions(user.key, query),
  ]);
  const nameOf = (key: string) =>
    options.members.find((member) => member.key === key)?.displayName ?? key;

  return (
    <ListControls query={query} options={options} more={more}>
      {transactions.length === 0 ? (
        <Text color="fg.muted">
          {t(isFiltered(query) ? "noMatches" : query.tab === "mine" ? "empty" : "emptyShared")}
        </Text>
      ) : (
        <Box as="ul" listStyleType="none" borderWidth="1px" borderRadius="md">
          {transactions.map((transaction) => (
            <Box
              as="li"
              key={transaction.id}
              borderBottomWidth="1px"
              _last={{ borderBottomWidth: "0" }}
            >
              <Row
                transaction={transaction}
                // In "mine" it's always the member.
                paidBy={query.tab === "shared" ? nameOf(transaction.paidByKey) : null}
              />
            </Box>
          ))}
        </Box>
      )}
    </ListControls>
  );
}

/** A row (spec 12.3): opens the transaction's page. */
function Row({ transaction, paidBy }: { transaction: TransactionView; paidBy: string | null }) {
  const t = useTranslations("transactionList");
  const { type } = transaction;
  const income = type === "INCOME";
  return (
    <Link
      asChild
      display="flex"
      w="full"
      px="4"
      py="3"
      textDecoration="none"
      _hover={{ bg: "bg.muted", textDecoration: "none" }}
    >
      <NextLink href={`/transactions/${transaction.id}`}>
        {/* Grows, so the amount is at the row's end; shrinks, so a long text is cut. */}
        <Stack as="span" gap="0.5" flex="1" minW="0" textAlign="start">
          <HStack as="span" gap="2">
            <Text as="span" fontWeight="medium" wordBreak="break-word">
              {transaction.category.name}
            </Text>
            {transaction.scope === "SHARED" && <Badge>{t("sharedBadge")}</Badge>}
          </HStack>
          {transaction.description && (
            <Text as="span" display="block" truncate>
              {transaction.description}
            </Text>
          )}
          <Text as="span" color="fg.muted" fontSize="sm">
            {formatDate(transaction.date)} · {transaction.paymentMethod.name}
            {paidBy && ` · ${t("paidBy", { type, name: paidBy })}`}
          </Text>
        </Stack>
        <Text
          as="span"
          fontWeight="semibold"
          whiteSpace="nowrap"
          ms="4"
          color={income ? "fg.success" : "fg"}
        >
          {formatMoney(transaction.amountAgorot, { plus: income })}
        </Text>
      </NextLink>
    </Link>
  );
}
