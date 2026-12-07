"use client";

import { Button, HStack } from "@chakra-ui/react";
import { Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useCanSave } from "@/components/connection/connection-state";
import { useCloseOnLeave } from "@/components/use-close-on-leave";
import type { GoneReason } from "@/modules/transactions/transactions";
import type { FormOptions, TransactionView } from "@/modules/transactions/types";
import { DeleteTransactionDialog } from "./delete-transaction-dialog";
import { TransactionFormDialog } from "./transaction-form-dialog";

type Props =
  | { transaction: TransactionView; options: FormOptions; gone: null }
  /** Gone since the page loaded (or never there): only a dialog still open shows. */
  | { transaction: null; options: null; gone: GoneReason };

/**
 * Edit and delete, on a transaction's page: whoever may see it may do both (spec 3.3).
 * When a reload finds the transaction gone (the other member deleted it, or made it
 * personal), an open dialog stays, with what was typed, and says why it can't be saved
 * (spec 28): it keeps the transaction as it last was.
 */
export function TransactionActions({ transaction, options, gone }: Props) {
  const t = useTranslations("transactionDetails");
  const [open, setOpen] = useState<"edit" | "delete" | null>(null);
  const close = () => setOpen(null);
  useCloseOnLeave(close);
  const canSave = useCanSave();

  // The latest loaded, kept for a dialog that outlives the transaction.
  const [kept, setKept] = useState(transaction && { transaction, options });
  if (transaction && (transaction !== kept?.transaction || options !== kept.options)) {
    setKept({ transaction, options });
  }
  if (!kept) return null;

  return (
    <>
      {transaction && (
        <HStack gap="3">
          <Button size="lg" variant="outline" disabled={!canSave} onClick={() => setOpen("edit")}>
            <Pencil aria-hidden />
            {t("edit")}
          </Button>
          <Button
            size="lg"
            variant="ghost"
            color="fg.error"
            disabled={!canSave}
            onClick={() => setOpen("delete")}
          >
            <Trash2 aria-hidden />
            {t("delete")}
          </Button>
        </HStack>
      )}
      {open === "edit" && (
        <TransactionFormDialog
          options={kept.options}
          transaction={kept.transaction}
          gone={gone}
          onClose={close}
        />
      )}
      {open === "delete" && (
        <DeleteTransactionDialog transaction={kept.transaction} gone={gone} onClose={close} />
      )}
    </>
  );
}
