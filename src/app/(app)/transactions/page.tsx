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
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { requireUser } from "@/modules/auth/current-user";
import { listLatestTransactions } from "@/modules/transactions/transactions";
import type { TransactionView } from "@/modules/transactions/types";

const LATEST = 20;

// All transactions (spec 12). For now the latest ones; the tabs, filters, search, sorting
// and "show more" are built in Phase 6.
export default function TransactionsPage() {
  const t = useTranslations("pages");
  return (
    <Container as="main" maxW="4xl" py={{ base: 6, md: 10 }}>
      <Stack gap="5">
        <Heading as="h1" size="2xl">
          {t("transactions")}
        </Heading>
        <Suspense fallback={<Skeleton h="64" />}>
          <Latest />
        </Suspense>
      </Stack>
    </Container>
  );
}

async function Latest() {
  const user = await requireUser();
  const transactions = await listLatestTransactions(user.key, LATEST);
  const t = await getTranslations("transactionList");
  if (transactions.length === 0) return <Text color="fg.muted">{t("empty")}</Text>;

  return (
    <>
      <Text color="fg.muted">{t("latest", { count: LATEST })}</Text>
      <Box as="ul" listStyleType="none" borderWidth="1px" borderRadius="md">
        {transactions.map((transaction) => (
          <Box
            as="li"
            key={transaction.id}
            borderBottomWidth="1px"
            _last={{ borderBottomWidth: "0" }}
          >
            <Row transaction={transaction} sharedLabel={t("shared")} />
          </Box>
        ))}
      </Box>
    </>
  );
}

/** A row (spec 12.3): opens the transaction's page. */
function Row({ transaction, sharedLabel }: { transaction: TransactionView; sharedLabel: string }) {
  const income = transaction.type === "INCOME";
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
            {transaction.scope === "SHARED" && <Badge>{sharedLabel}</Badge>}
          </HStack>
          {transaction.description && (
            <Text as="span" display="block" truncate>
              {transaction.description}
            </Text>
          )}
          <Text as="span" color="fg.muted" fontSize="sm">
            {formatDate(transaction.date)} · {transaction.paymentMethod.name}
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
