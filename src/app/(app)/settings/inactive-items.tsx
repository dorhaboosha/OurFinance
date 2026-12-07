"use client";

import { Box, Button, HStack, Heading, Stack, Text } from "@chakra-ui/react";
import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { reportRequest, useCanSave } from "@/components/connection/connection-state";
import { toaster } from "@/components/toaster";
import type { NamedItem } from "@/modules/named-items/types";
import type { ItemActionResult } from "./actions";

type Group = {
  /** Key in settings.inactive for the group's heading. */
  title: "expenseCategories" | "incomeCategories" | "paymentMethods";
  items: NamedItem[];
  setActive: (id: string, version: number, active: boolean) => Promise<ItemActionResult>;
};

/**
 * Turned-off categories and the user's turned-off payment methods, each with "turn back
 * on" (spec 18.6). Turning back on changes no transaction.
 */
export function InactiveItems({ groups }: { groups: Group[] }) {
  const t = useTranslations("settings.inactive");
  const [busyId, setBusyId] = useState<string | null>(null);
  const canSave = useCanSave();
  const shown = groups.filter((group) => group.items.length > 0);

  async function reactivate(group: Group, item: NamedItem) {
    setBusyId(item.id);
    try {
      const result = await group.setActive(item.id, item.version, true);
      if (result.ok)
        toaster.create({ type: "success", title: t("reactivated", { name: item.name }) });
      else toaster.create({ type: "error", title: "message" in result ? result.message : "" });
    } catch {
      reportRequest(false);
      toaster.create({ type: "error", title: t("failed") });
    } finally {
      setBusyId(null);
    }
  }

  if (shown.length === 0) return <Text color="fg.muted">{t("empty")}</Text>;

  return (
    <Stack gap="5">
      {shown.map((group) => (
        <Stack key={group.title} gap="2">
          <Heading as="h3" size="sm">
            {t(group.title)}
          </Heading>
          <Box as="ul" listStyleType="none" borderWidth="1px" borderRadius="md">
            {group.items.map((item) => (
              <HStack
                as="li"
                key={item.id}
                justify="space-between"
                gap="2"
                ps="4"
                pe="1"
                py="1"
                borderBottomWidth="1px"
                _last={{ borderBottomWidth: "0" }}
              >
                <Text color="fg.muted" wordBreak="break-word">
                  {item.name}
                </Text>
                <Button
                  variant="ghost"
                  size="lg"
                  flexShrink={0}
                  aria-label={t("reactivateItem", { name: item.name })}
                  loading={busyId === item.id}
                  disabled={!canSave}
                  onClick={() => void reactivate(group, item)}
                >
                  <RotateCcw />
                  {t("reactivate")}
                </Button>
              </HStack>
            ))}
          </Box>
        </Stack>
      ))}
    </Stack>
  );
}
