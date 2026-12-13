"use client";

import { Alert, Button, CloseButton, Dialog, Field, Input, Portal, Stack } from "@chakra-ui/react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import type { ItemActionResult } from "@/app/(app)/settings/actions";
import { CantSaveNote } from "@/components/connection/cant-save-note";
import { reportRequest, useCanSave } from "@/components/connection/connection-state";
import { dialogFromMdUp } from "@/components/dialog-styles";
import type { NamedItem } from "@/modules/named-items/types";

type Props = {
  title: string;
  label: string;
  initialName?: string;
  maxLength: number;
  /** Saves the name; the dialog closes on success. */
  submit: (name: string) => Promise<ItemActionResult>;
  /** Turns an inactive item with the same name back on (spec 6.2). */
  reactivate?: (item: NamedItem) => Promise<ItemActionResult>;
  /** Closes the dialog; with a message, after saving or when there is nothing to save. */
  onClose: (saved?: NamedItem) => void;
};

/** Adds or renames a category or a payment method: one name field (spec 6.2, 7.2). */
export function NameDialog({
  title,
  label,
  initialName = "",
  maxLength,
  submit,
  reactivate,
  onClose,
}: Props) {
  const t = useTranslations("nameDialog");
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(initialName);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [inactive, setInactive] = useState<NamedItem | null>(null);
  const [pending, setPending] = useState(false);
  const canSave = useCanSave();

  async function run(action: () => Promise<ItemActionResult>) {
    if (pending || !canSave) return;
    setPending(true);
    setMessage(null);
    setInactive(null);
    try {
      const result = await action();
      if (result.ok) {
        onClose(result.item);
        return;
      }
      if ("fieldError" in result) {
        setFieldError(result.fieldError);
        inputRef.current?.focus();
      } else {
        setMessage(result.message);
        setInactive(result.reactivate ?? null);
      }
    } catch {
      reportRequest(false);
      // The data typed stays in the form (spec 5.5).
      setMessage(t("generic"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog.Root
      open
      // Stays open while saving: a late answer could otherwise close a dialog opened since.
      onOpenChange={(details) => !details.open && !pending && onClose()}
      initialFocusEl={() => inputRef.current}
      size={{ base: "full", md: "md" }}
      placement="center"
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content asChild css={dialogFromMdUp}>
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void run(() => submit(name));
              }}
            >
              <Dialog.Header>
                <Dialog.Title>{title}</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                <Stack gap="4">
                  <CantSaveNote />
                  <Field.Root invalid={!!fieldError} required>
                    <Field.Label>{label}</Field.Label>
                    <Input
                      ref={inputRef}
                      value={name}
                      maxLength={maxLength * 2}
                      autoComplete="off"
                      size="lg"
                      onChange={(event) => {
                        setName(event.target.value);
                        setFieldError(null);
                        setInactive(null);
                      }}
                    />
                    {fieldError && <Field.ErrorText>{fieldError}</Field.ErrorText>}
                  </Field.Root>
                  {message && (
                    <Alert.Root status={inactive ? "info" : "error"}>
                      <Alert.Indicator />
                      <Alert.Content>
                        <Alert.Description>{message}</Alert.Description>
                      </Alert.Content>
                    </Alert.Root>
                  )}
                  {inactive && reactivate && (
                    <Button
                      variant="outline"
                      size="lg"
                      alignSelf="start"
                      loading={pending}
                      disabled={!canSave}
                      onClick={() => void run(() => reactivate(inactive))}
                    >
                      {t("reactivate")}
                    </Button>
                  )}
                </Stack>
              </Dialog.Body>
              <Dialog.Footer>
                <Dialog.ActionTrigger asChild>
                  <Button variant="outline" size={{ base: "md", md: "lg" }}>
                    {t("cancel")}
                  </Button>
                </Dialog.ActionTrigger>
                <Button
                  type="submit"
                  size={{ base: "md", md: "lg" }}
                  loading={pending}
                  disabled={!canSave}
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
