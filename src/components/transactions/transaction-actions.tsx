"use client";

import { Button, HStack } from "@chakra-ui/react";
import { Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useCloseOnLeave } from "@/components/use-close-on-leave";
import type { FormOptions, TransactionView } from "@/modules/transactions/types";
import { DeleteTransactionDialog } from "./delete-transaction-dialog";
import { TransactionFormDialog } from "./transaction-form-dialog";

/** Edit and delete, on a transaction's page: whoever may see it may do both (spec 3.3). */
export function TransactionActions({
  transaction,
  options,
}: {
  transaction: TransactionView;
  options: FormOptions;
}) {
  const t = useTranslations("transactionDetails");
  const [open, setOpen] = useState<"edit" | "delete" | null>(null);
  const close = () => setOpen(null);
  useCloseOnLeave(close);

  return (
    <HStack gap="3">
      <Button size="lg" variant="outline" onClick={() => setOpen("edit")}>
        <Pencil aria-hidden />
        {t("edit")}
      </Button>
      <Button size="lg" variant="ghost" color="fg.error" onClick={() => setOpen("delete")}>
        <Trash2 aria-hidden />
        {t("delete")}
      </Button>
      {open === "edit" && (
        <TransactionFormDialog options={options} transaction={transaction} onClose={close} />
      )}
      {open === "delete" && <DeleteTransactionDialog transaction={transaction} onClose={close} />}
    </HStack>
  );
}
