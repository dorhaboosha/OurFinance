import { Box, Stack, Text } from "@chakra-ui/react";
import { useTranslations } from "next-intl";
import { formatDateTime } from "@/lib/dates";
import { FIELDS, describeChanges, describeTransaction } from "@/modules/transactions/describe";
import type { HistoryEvent } from "@/modules/transactions/history";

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

  function linesOf(event: HistoryEvent): string[] {
    if (event.action === "UPDATE") return describeChanges(event.changes, t, nameOf);
    const fields = FIELDS.filter((field) => field !== "scope");
    return [describeTransaction(event.snapshot, fields, t, nameOf)];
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
