"use client";

import { Switch, Text } from "@chakra-ui/react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { reportRequest, useCanSave } from "@/components/connection/connection-state";
import { toaster } from "@/components/toaster";
import { setNotificationsAction } from "./actions";

/** Turns the signed-in user's notifications on or off (spec 14.5). */
export function NotificationsSwitch({ enabled }: { enabled: boolean }) {
  const t = useTranslations("settings.notifications");
  // Shown at once; the server's value takes over again when the save is done.
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const checked = optimistic ?? enabled;
  const latestChange = useRef(0);
  const canSave = useCanSave();

  async function change(next: boolean) {
    const thisChange = ++latestChange.current;
    setOptimistic(next);
    try {
      const result = await setNotificationsAction(next);
      if (!result.ok) toaster.create({ type: "error", title: t("failed") });
    } catch {
      reportRequest(false);
      toaster.create({ type: "error", title: t("failed") });
    } finally {
      // An earlier save finishing must not undo a newer choice still being saved.
      if (thisChange === latestChange.current) setOptimistic(null);
    }
  }

  return (
    <>
      <Switch.Root
        checked={checked}
        onCheckedChange={(details) => void change(details.checked)}
        disabled={!canSave}
        size="lg"
        minH="11"
        alignItems="center"
      >
        {/* A switch to screen readers too ("on"/"off"), not a checkbox. */}
        <Switch.HiddenInput role="switch" />
        {/* On: the brand color, as every other "on" in the app (Chakra's default is black). */}
        <Switch.Control _checked={{ bg: "brand" }}>
          <Switch.Thumb />
        </Switch.Control>
        <Switch.Label>{t("label")}</Switch.Label>
      </Switch.Root>
      <Text color="fg.muted" fontSize="sm">
        {t("help")}
      </Text>
    </>
  );
}
