"use client";

import { Box, Button, HStack, IconButton, Stack, Text } from "@chakra-ui/react";
import { Pencil, Plus, Power } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ItemActionResult } from "@/app/(app)/settings/actions";
import { reportRequest, useCanSave } from "@/components/connection/connection-state";
import { NameDialog } from "@/components/name-dialog";
import { toaster } from "@/components/toaster";
import type { NamedItem } from "@/modules/named-items/types";

type Props = {
  /** The active items, in their order. Always the latest from the server. */
  items: NamedItem[];
  /** Messages namespace with the list's texts (settings.expenseCategories, ...). */
  ns: "settings.expenseCategories" | "settings.incomeCategories" | "settings.paymentMethods";
  maxLength: number;
  create: (name: string) => Promise<ItemActionResult>;
  rename: (id: string, version: number, name: string) => Promise<ItemActionResult>;
  setActive: (id: string, version: number, active: boolean) => Promise<ItemActionResult>;
  /** Shown when there are no active items; none: the list is just empty. */
  showEmpty?: boolean;
};

type Editing = { mode: "create" } | { mode: "rename"; item: NamedItem };

/**
 * A list of names that can be added, renamed and turned off (spec 6.2, 7.2): a category
 * list or the user's payment methods. Turned-off items move to "inactive items".
 * Renders straight from the server's props, so a refresh always shows the latest.
 */
export function ItemsManager({
  items,
  ns,
  maxLength,
  create,
  rename,
  setActive,
  showEmpty,
}: Props) {
  const t = useTranslations(ns);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const canSave = useCanSave();

  async function deactivate(item: NamedItem) {
    setBusyId(item.id);
    try {
      const result = await setActive(item.id, item.version, false);
      if (result.ok) toaster.create({ type: "success", title: t("deactivated") });
      else toaster.create({ type: "error", title: "message" in result ? result.message : "" });
    } catch {
      reportRequest(false);
      toaster.create({ type: "error", title: t("deactivateFailed") });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Stack gap="3">
      {items.length > 0 ? (
        <Box as="ul" listStyleType="none" borderWidth="1px" borderRadius="md">
          {items.map((item) => (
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
              <Text wordBreak="break-word">{item.name}</Text>
              <HStack gap="1" flexShrink={0}>
                <IconButton
                  variant="ghost"
                  size="lg"
                  aria-label={t("rename", { name: item.name })}
                  disabled={!canSave}
                  onClick={() => setEditing({ mode: "rename", item })}
                >
                  <Pencil />
                </IconButton>
                <IconButton
                  variant="ghost"
                  size="lg"
                  aria-label={t("deactivate", { name: item.name })}
                  loading={busyId === item.id}
                  disabled={!canSave}
                  onClick={() => void deactivate(item)}
                >
                  <Power />
                </IconButton>
              </HStack>
            </HStack>
          ))}
        </Box>
      ) : (
        showEmpty && <Text color="fg.muted">{t("empty")}</Text>
      )}
      <Button
        variant="outline"
        size="lg"
        alignSelf="start"
        disabled={!canSave}
        onClick={() => setEditing({ mode: "create" })}
      >
        <Plus />
        {t("add")}
      </Button>

      {editing && (
        <NameDialog
          title={t(editing.mode === "create" ? "addTitle" : "renameTitle")}
          label={t("nameLabel")}
          initialName={editing.mode === "rename" ? editing.item.name : ""}
          maxLength={maxLength}
          submit={(name) =>
            editing.mode === "create"
              ? create(name)
              : rename(editing.item.id, editing.item.version, name)
          }
          reactivate={(item) => setActive(item.id, item.version, true)}
          onClose={() => setEditing(null)}
        />
      )}
    </Stack>
  );
}
