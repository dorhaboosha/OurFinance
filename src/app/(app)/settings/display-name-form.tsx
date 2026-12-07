"use client";

import { Button, Field, HStack, Input } from "@chakra-ui/react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { reportRequest, useCanSave } from "@/components/connection/connection-state";
import { toaster } from "@/components/toaster";
import { updateDisplayNameAction } from "./actions";

/** Changes the signed-in user's display name (spec 3.5). */
export function DisplayNameForm({
  displayName,
  maxLength,
}: {
  displayName: string;
  maxLength: number;
}) {
  const t = useTranslations("settings.profile");
  const [name, setName] = useState(displayName);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const canSave = useCanSave();
  // The saved name changed under the form (saved here, or from another device): take it,
  // unless the user is in the middle of typing another.
  const [base, setBase] = useState(displayName);
  if (displayName !== base) {
    if (name === base) setName(displayName);
    setBase(displayName);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!canSave) return;
    const submitted = name;
    setPending(true);
    try {
      const result = await updateDisplayNameAction(submitted);
      if (result.ok) {
        setError(null);
        // The name as saved: trimmed, with runs of spaces collapsed. Not over anything
        // typed while it was being saved.
        setName((current) => (current === submitted ? result.name : current));
        toaster.create({ type: "success", title: t("saved") });
      } else {
        setError(result.fieldError);
      }
    } catch {
      reportRequest(false);
      setError(t("failed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={save} noValidate>
      <Field.Root invalid={!!error} required>
        <Field.Label>{t("nameLabel")}</Field.Label>
        <HStack w="full" align="start">
          <Input
            value={name}
            size="lg"
            autoComplete="nickname"
            maxLength={maxLength * 2}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
          <Button
            type="submit"
            size="lg"
            loading={pending}
            disabled={!canSave}
            bg="brand"
            color="white"
            _hover={{ bg: "brandHover" }}
          >
            {t("save")}
          </Button>
        </HStack>
        {error ? (
          <Field.ErrorText>{error}</Field.ErrorText>
        ) : (
          <Field.HelperText>{t("nameHelp", { max: maxLength })}</Field.HelperText>
        )}
      </Field.Root>
    </form>
  );
}
