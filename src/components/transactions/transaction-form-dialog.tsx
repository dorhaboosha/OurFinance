"use client";

import {
  Alert,
  Button,
  CloseButton,
  Dialog,
  Field,
  Grid,
  Input,
  InputGroup,
  Portal,
  SegmentGroup,
  Stack,
  Text,
  Textarea,
} from "@chakra-ui/react";
import { useTranslations } from "next-intl";
import { type FormEvent, useId, useRef, useState } from "react";
import { createTransactionAction, updateTransactionAction } from "@/app/(app)/transactions/actions";
import { CantSaveNote } from "@/components/connection/cant-save-note";
import { reportRequest, useCanSave } from "@/components/connection/connection-state";
import { dialogFromMdUp } from "@/components/dialog-styles";
import { Select, type SelectItem } from "@/components/select";
import { toaster } from "@/components/toaster";
import { useHasLeft } from "@/components/use-close-on-leave";
import { appConfig } from "@/config/app.config";
import { formatDate, localDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import {
  formValuesOf,
  mergeLatest,
  newFormValues,
  overlaps,
  resolveForm,
  withSavedOptions,
} from "@/modules/transactions/form";
import type { GoneReason } from "@/modules/transactions/transactions";
import type { FormOptions, TransactionView } from "@/modules/transactions/types";
import {
  type TransactionField,
  type TransactionFieldErrors,
  type TransactionInput,
  validateTransaction,
} from "@/modules/transactions/validation";

type Props = {
  options: FormOptions;
  /** The transaction being edited, always the latest loaded; none for a new one. */
  transaction?: TransactionView;
  /** The transaction is gone since (spec 28): what was typed stays, and can't be saved. */
  gone?: GoneReason | null;
  onClose: () => void;
};

const { limits } = appConfig;

/**
 * Adds or edits a transaction (spec 5). Rendered only while open, so every opening starts
 * from fresh values. A save that is refused or fails leaves what was typed.
 */
export function TransactionFormDialog({ options, transaction, gone: goneSince, onClose }: Props) {
  const t = useTranslations("transactionForm");
  const tErrors = useTranslations("transactionErrors");
  const tGone = useTranslations("transactionGone");
  const formRef = useRef<HTMLFormElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const hasLeft = useHasLeft();

  // The dialog opens on a click, so this is the date now, in Israel.
  const [today] = useState(() => localDate());
  const [chosen, setChosen] = useState<TransactionInput>(() =>
    transaction ? formValuesOf(transaction) : newFormValues(options.userKey, today),
  );
  // Changed by the other member while open (a reload brings it): take the new values,
  // except where the user has changed the field.
  const [loaded, setLoaded] = useState(transaction);
  // The version a save goes with: the latest whose changes the user has. Not one where
  // the other member changed a field the user changed too: the save then goes with the
  // version before it, so it's refused and says so (spec 28) instead of silently writing
  // over it. A refused save says which version is current, and the next save goes with it.
  const [base, setBase] = useState(transaction?.version ?? 0);
  if (transaction && loaded && transaction.version !== loaded.version) {
    const before = formValuesOf(loaded);
    const after = formValuesOf(transaction);
    // Held back, or already moved past by a refused save: stays.
    if (base === loaded.version && !overlaps(chosen, before, after)) {
      setBase(transaction.version);
    }
    setChosen(mergeLatest(chosen, before, after));
    setLoaded(transaction);
  }
  const { values, categories, paymentMethods } = resolveForm(
    chosen,
    withSavedOptions(options, transaction),
  );

  const [errors, setErrors] = useState<TransactionFieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [pending, setPending] = useState(false);
  const canSave = useCanSave();
  // Gone since, as the page found on its last load. Not while saving: the save's own
  // answer comes first (the page reloads with it).
  const goneNow = gone || (!!goneSince && !pending);
  // A refused save moved on to the current version, whose values haven't loaded yet:
  // saving now would write the old values of the fields the user didn't touch.
  const awaitingLatest = !!loaded && base > loaded.version;
  const shownMessage = goneSince && !pending ? tGone(goneSince) : message;

  function set(field: TransactionField, value: string) {
    setChosen((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function showErrors(fieldErrors: TransactionFieldErrors) {
    setErrors(fieldErrors);
    // After the fields have rendered as invalid.
    requestAnimationFrame(() =>
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
    );
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (pending || !canSave || goneNow || awaitingLatest) return;
    setMessage(null);
    // Mistakes show at once; the server checks everything again.
    const validation = validateTransaction(values, localDate());
    if (!validation.ok) return showErrors(validation.errors);

    setPending(true);
    try {
      const result = transaction
        ? await updateTransactionAction(transaction.id, base, values)
        : await createTransactionAction(values);
      if (result.ok) {
        toaster.create({ type: "success", title: t("saved", { type: values.type }) });
        if (!hasLeft.current) onClose();
      } else if (result.reason === "invalid") {
        showErrors(result.errors);
      } else if (result.reason === "stale") {
        // Said, and the latest loads with the answer: the next save goes with it.
        setBase(result.version);
        setMessage(t("stale"));
      } else {
        setGone(true);
        setMessage(tGone(result.reason));
      }
    } catch {
      reportRequest(false);
      setMessage(t(transaction ? "editFailed" : "createFailed"));
    } finally {
      setPending(false);
    }
  }

  function close() {
    // Not while saving: the answer belongs to this dialog.
    if (pending) return;
    onClose();
  }

  const field = (name: TransactionField) => ({ invalid: !!errors[name] });
  const error = (name: TransactionField) => {
    const code = errors[name];
    if (!code) return null;
    return (
      <Field.ErrorText>
        {tErrors(code, {
          minAmount: formatMoney(limits.amountMinAgorot),
          maxAmount: formatMoney(limits.amountMaxAgorot),
          minDate: formatDate(limits.minTransactionDate),
          maxLength: limits.descriptionMaxLength,
        })}
      </Field.ErrorText>
    );
  };
  const itemsOf = (list: { id: string; name: string; isActive: boolean }[]) =>
    list.map((item) => ({
      value: item.id,
      label: item.isActive ? item.name : t("inactive", { name: item.name }),
    }));

  const payer = options.members.find((member) => member.key === values.paidByKey);
  const noPaymentMethods = paymentMethods.length === 0;

  return (
    <Dialog.Root
      open
      onOpenChange={(details) => !details.open && close()}
      initialFocusEl={() => amountRef.current}
      size={{ base: "full", md: "lg" }}
      placement="center"
      scrollBehavior="inside"
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content asChild css={dialogFromMdUp}>
            <form ref={formRef} onSubmit={save} noValidate>
              <Dialog.Header>
                <Dialog.Title>{t(transaction ? "editTitle" : "createTitle")}</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                <Stack gap="5">
                  {shownMessage && (
                    <Alert.Root status={goneNow ? "warning" : "error"}>
                      <Alert.Indicator />
                      <Alert.Title>{shownMessage}</Alert.Title>
                    </Alert.Root>
                  )}
                  {!goneNow && <CantSaveNote />}

                  <Choice
                    label={t("type")}
                    value={values.type}
                    onChange={(value) => set("type", value)}
                    items={[
                      { value: "EXPENSE", label: t("expense") },
                      { value: "INCOME", label: t("income") },
                    ]}
                  />

                  <Grid templateColumns="1fr 1fr" gap="4" alignItems="start">
                    <Field.Root required {...field("amount")}>
                      <Field.Label>{t("amount")}</Field.Label>
                      <InputGroup endElement="₪">
                        <Input
                          ref={amountRef}
                          value={values.amount}
                          onChange={(event) => set("amount", event.target.value)}
                          inputMode="decimal"
                          autoComplete="off"
                          maxLength={20}
                          size="lg"
                        />
                      </InputGroup>
                      {error("amount")}
                    </Field.Root>
                    <Field.Root required {...field("date")}>
                      <Field.Label>{t("date")}</Field.Label>
                      <Input
                        type="date"
                        value={values.date}
                        min={limits.minTransactionDate}
                        max={today}
                        onChange={(event) => set("date", event.target.value)}
                        size="lg"
                      />
                      {error("date")}
                    </Field.Root>
                  </Grid>

                  <Field.Root required {...field("categoryId")}>
                    <Field.Label>{t("category")}</Field.Label>
                    <Select
                      value={values.categoryId}
                      onChange={(value) => set("categoryId", value)}
                      placeholder={t("chooseCategory")}
                      items={itemsOf(categories)}
                    />
                    {error("categoryId")}
                  </Field.Root>

                  <Choice
                    label={t("scope")}
                    value={values.scope}
                    onChange={(value) => set("scope", value)}
                    items={[
                      { value: "PERSONAL", label: t("personal") },
                      { value: "SHARED", label: t("shared") },
                    ]}
                  />

                  <Field.Root
                    required
                    disabled={values.scope === "PERSONAL"}
                    {...field("paidByKey")}
                  >
                    <Field.Label>{t("paidBy", { type: values.type })}</Field.Label>
                    <Select
                      value={values.paidByKey}
                      onChange={(value) => set("paidByKey", value)}
                      items={options.members.map((member) => ({
                        value: member.key,
                        label: member.displayName,
                      }))}
                    />
                    {values.scope === "PERSONAL" && (
                      <Field.HelperText>{t("personalHelp")}</Field.HelperText>
                    )}
                    {error("paidByKey")}
                  </Field.Root>

                  {noPaymentMethods ? (
                    <Alert.Root status="warning">
                      <Alert.Indicator />
                      <Alert.Title>
                        {values.paidByKey === options.userKey
                          ? t("noPaymentMethods")
                          : t("partnerNoPaymentMethods", { name: payer?.displayName ?? "" })}
                      </Alert.Title>
                    </Alert.Root>
                  ) : (
                    <Field.Root required {...field("paymentMethodId")}>
                      <Field.Label>{t("paymentMethod")}</Field.Label>
                      <Select
                        value={values.paymentMethodId}
                        onChange={(value) => set("paymentMethodId", value)}
                        placeholder={t("choosePaymentMethod")}
                        items={itemsOf(paymentMethods)}
                      />
                      {error("paymentMethodId")}
                    </Field.Root>
                  )}

                  <Field.Root {...field("description")}>
                    <Field.Label>{t("description")}</Field.Label>
                    <Textarea
                      value={values.description}
                      onChange={(event) => set("description", event.target.value)}
                      rows={2}
                      size="lg"
                    />
                    {error("description")}
                  </Field.Root>
                </Stack>
              </Dialog.Body>
              <Dialog.Footer>
                <Button
                  variant="outline"
                  size={{ base: "md", md: "lg" }}
                  onClick={close}
                  disabled={pending}
                >
                  {t("cancel")}
                </Button>
                <Button
                  type="submit"
                  size={{ base: "md", md: "lg" }}
                  loading={pending}
                  loadingText={t("saving")}
                  disabled={goneNow || noPaymentMethods || !canSave || awaitingLatest}
                  bg="brand"
                  color="white"
                  _hover={{ bg: "brandHover" }}
                >
                  {t("save")}
                </Button>
              </Dialog.Footer>
              <Dialog.CloseTrigger asChild>
                <CloseButton size="lg" aria-label={t("close")} />
              </Dialog.CloseTrigger>
            </form>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}

/** A few choices side by side, one always chosen. */
function Choice({
  label,
  value,
  onChange,
  items,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  items: SelectItem[];
}) {
  const id = useId();
  return (
    <Stack gap="1.5">
      <Text id={id} textStyle="sm" fontWeight="medium">
        {label}
      </Text>
      <SegmentGroup.Root
        aria-labelledby={id}
        value={value}
        onValueChange={(details) => details.value && onChange(details.value)}
        size="lg"
        w="full"
      >
        <SegmentGroup.Indicator bg="brand" />
        {items.map((item) => (
          <SegmentGroup.Item
            key={item.value}
            value={item.value}
            flex="1"
            _checked={{ color: "white", fontWeight: "semibold" }}
          >
            <SegmentGroup.ItemText>{item.label}</SegmentGroup.ItemText>
            <SegmentGroup.ItemHiddenInput />
          </SegmentGroup.Item>
        ))}
      </SegmentGroup.Root>
    </Stack>
  );
}
