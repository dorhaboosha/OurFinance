"use client";

import { Button } from "@chakra-ui/react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useCanSave } from "@/components/connection/connection-state";
import { useCloseOnLeave } from "@/components/use-close-on-leave";
import type { FormOptions } from "@/modules/transactions/types";
import { TransactionFormDialog } from "./transaction-form-dialog";

/** The button that opens the form for a new transaction (spec 5.1). */
export function AddTransactionButton({ options }: { options: FormOptions }) {
  const t = useTranslations("transactionForm");
  const [open, setOpen] = useState(false);
  const canSave = useCanSave();
  useCloseOnLeave(() => setOpen(false));

  return (
    <>
      <Button
        size="lg"
        alignSelf="start"
        disabled={!canSave}
        onClick={() => setOpen(true)}
        bg="brand"
        color="white"
        _hover={{ bg: "brandHover" }}
      >
        <Plus aria-hidden />
        {t("add")}
      </Button>
      {open && <TransactionFormDialog options={options} onClose={() => setOpen(false)} />}
    </>
  );
}
