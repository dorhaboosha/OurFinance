import { Container, DataList, Heading, Link, Skeleton, Stack, Text } from "@chakra-ui/react";
import NextLink from "next/link";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { TransactionActions } from "@/components/transactions/transaction-actions";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { requireUser } from "@/modules/auth/current-user";
import { getFormOptions, getTransaction } from "@/modules/transactions/transactions";

// A transaction's page (spec 13.1). The change history is shown from Phase 6.
export default function TransactionPage({ params }: PageProps<"/transactions/[id]">) {
  const t = useTranslations("transactionDetails");
  return (
    <Container as="main" maxW="2xl" py={{ base: 6, md: 10 }}>
      <Stack gap="6">
        <Heading as="h1" size="2xl">
          {t("title")}
        </Heading>
        <Suspense fallback={<Skeleton h="80" />}>
          {params.then(({ id }) => (
            <Details id={id} />
          ))}
        </Suspense>
        <Link asChild color="brand" alignSelf="start" minH="11">
          <NextLink href="/transactions">{t("back")}</NextLink>
        </Link>
      </Stack>
    </Container>
  );
}

async function Details({ id }: { id: string }) {
  const user = await requireUser();
  const t = await getTranslations("transactionDetails");
  const transaction = await getTransaction(user.key, id);
  // Deleted, never there, or the partner's own: the same to whoever asks (spec 13.1).
  if (!transaction) return <Text>{t("notFound")}</Text>;

  const options = await getFormOptions(user.key);
  const nameOf = (key: string) =>
    options.members.find((member) => member.key === key)?.displayName ?? key;
  const itemName = (item: { name: string; isActive: boolean }) =>
    item.isActive ? item.name : t("inactive", { name: item.name });
  const { type } = transaction;
  const rows = [
    { label: t("type"), value: t("typeName", { type }) },
    { label: t("date"), value: formatDate(transaction.date) },
    { label: t("category"), value: itemName(transaction.category) },
    { label: t("scope"), value: t("scopeName", { scope: transaction.scope }) },
    { label: t("paidBy", { type }), value: nameOf(transaction.paidByKey) },
    { label: t("paymentMethod"), value: itemName(transaction.paymentMethod) },
    ...(transaction.description
      ? [{ label: t("description"), value: transaction.description }]
      : []),
    {
      label: t("created"),
      value: t("createdBy", {
        name: nameOf(transaction.createdByKey),
        at: formatDateTime(transaction.createdAt),
      }),
    },
  ];

  return (
    <Stack gap="6">
      <Text fontSize="4xl" fontWeight="bold" color={type === "INCOME" ? "fg.success" : "fg"}>
        {formatMoney(transaction.amountAgorot, { plus: type === "INCOME" })}
      </Text>
      <DataList.Root orientation="horizontal" size="lg">
        {rows.map(({ label, value }) => (
          <DataList.Item key={label}>
            <DataList.ItemLabel>{label}</DataList.ItemLabel>
            <DataList.ItemValue wordBreak="break-word">{value}</DataList.ItemValue>
          </DataList.Item>
        ))}
      </DataList.Root>
      <TransactionActions transaction={transaction} options={options} />
    </Stack>
  );
}
