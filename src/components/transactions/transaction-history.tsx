import { Box, Stack, Text } from "@chakra-ui/react";
import { useTranslations } from "next-intl";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { HistoryEvent, Named, TransactionSnapshot } from "@/modules/transactions/history";

type Field = keyof TransactionSnapshot;

// In the order of the transaction's page.
const FIELDS: Field[] = [
  "amountAgorot",
  "type",
  "date",
  "category",
  "scope",
  "paidByKey",
  "paymentMethod",
  "description",
];

/**
 * A shared transaction's change history (spec 13.2), folded until asked for: who, when and
 * what, newest first. Names of categories and payment methods are as they were then;
 * members have their current name.
 */
export function TransactionHistory({
  events,
  nameOf,
}: {
  events: HistoryEvent[];
  nameOf: (memberKey: string) => string;
}) {
  const t = useTranslations("transactionHistory");

  function valueOf(field: Field, value: unknown): string {
    switch (field) {
      case "amountAgorot":
        return formatMoney(value as number);
      case "type":
        return t("typeName", { type: value as string });
      case "date":
        return formatDate(value as string);
      case "scope":
        return t("scopeName", { scope: value as string });
      case "paidByKey":
        return nameOf(value as string);
      case "category":
      case "paymentMethod":
        return (value as Named).name;
      case "description":
        return (value as string | null) ?? t("none");
    }
  }

  function linesOf(event: HistoryEvent): string[] {
    if (event.action === "UPDATE") {
      return FIELDS.flatMap((field) => {
        const change = event.changes[field];
        if (!change) return [];
        const from = valueOf(field, change.from);
        const to = valueOf(field, change.to);
        return [t("change", { field: t(`fields.${field}`), from, to })];
      });
    }
    const { snapshot } = event;
    return [
      FIELDS.filter((field) => field !== "scope" && snapshot[field] !== null)
        .map((field) => valueOf(field, snapshot[field]))
        .join(" · "),
    ];
  }

  return (
    <Box as="details" borderWidth="1px" borderRadius="md">
      <Box as="summary" cursor="pointer" px="4" py="3" fontWeight="medium">
        {t("title")}
      </Box>
      <Stack as="ul" listStyleType="none" gap="0">
        {events.map((event) => (
          <Stack as="li" key={event.id} gap="0.5" px="4" py="3" borderTopWidth="1px">
            <Text fontWeight="medium">{t("actions", { action: event.action })}</Text>
            <Text color="fg.muted" fontSize="sm">
              {nameOf(event.actorKey)}, {formatDateTime(event.occurredAt)}
            </Text>
            {linesOf(event).map((line) => (
              <Text key={line} wordBreak="break-word">
                {line}
              </Text>
            ))}
          </Stack>
        ))}
      </Stack>
    </Box>
  );
}
