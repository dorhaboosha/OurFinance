"use client";

import { Alert, Button, Dialog, Portal, Text } from "@chakra-ui/react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { deleteTransactionAction } from "@/app/(app)/transactions/actions";
import { toaster } from "@/components/toaster";
import { useHasLeft } from "@/components/use-close-on-leave";
import { formatMoney } from "@/lib/money";
import type { TransactionView } from "@/modules/transactions/types";
import { latestListHref } from "./back-to-list";

type Props = {
  /** Always the latest loaded. */
  transaction: TransactionView;
  onClose: () => void;
};

/** Asks before deleting (spec 13.3). Focus starts on "cancel", so Enter alone never deletes. */
export function DeleteTransactionDialog({ transaction, onClose }: Props) {
  const t = useTranslations("deleteTransaction");
  const tGone = useTranslations("transactionGone");
  const router = useRouter();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const hasLeft = useHasLeft();
  const [message, setMessage] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [pending, setPending] = useState(false);
  const { type } = transaction;

  async function confirm() {
    setPending(true);
    setMessage(null);
    try {
      const result = await deleteTransactionAction(transaction.id, transaction.version);
      if (result.ok) {
        toaster.create({ type: "success", title: t("deleted", { type }) });
        if (hasLeft.current) {
          // They stay where they went, which may be the list that still shows it.
          router.refresh();
          return;
        }
        onClose();
        // Replaced, so "back" doesn't lead to a page with nothing to show.
        router.replace(latestListHref());
      } else if (result.reason === "notFound" || result.reason === "noLongerShared") {
        setGone(true);
        setMessage(tGone(result.reason));
      } else {
        setMessage(t("stale"));
      }
    } catch {
      setMessage(t("failed"));
    } finally {
      setPending(false);
    }
  }

  function close() {
    if (pending) return;
    onClose();
    if (gone) router.refresh();
  }

  return (
    <Dialog.Root
      open
      role="alertdialog"
      onOpenChange={(details) => !details.open && close()}
      initialFocusEl={() => cancelRef.current}
      size="sm"
      placement="center"
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content mx="4">
            <Dialog.Header>
              <Dialog.Title>{t("title", { type })}</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body display="flex" flexDirection="column" gap="4">
              <Text>
                {t("body", {
                  category: transaction.category.name,
                  amount: formatMoney(transaction.amountAgorot),
                })}
              </Text>
              {transaction.scope === "SHARED" && <Text>{t("shared")}</Text>}
              {message && (
                <Alert.Root status={gone ? "warning" : "error"}>
                  <Alert.Indicator />
                  <Alert.Title>{message}</Alert.Title>
                </Alert.Root>
              )}
            </Dialog.Body>
            <Dialog.Footer>
              <Button
                ref={cancelRef}
                variant="outline"
                size="lg"
                onClick={close}
                disabled={pending}
              >
                {t("cancel")}
              </Button>
              <Button
                colorPalette="red"
                size="lg"
                onClick={confirm}
                loading={pending}
                loadingText={t("deleting")}
                disabled={gone}
              >
                {t("confirm")}
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
