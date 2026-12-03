"use client";

import { IconButton, Popover, Portal, Text } from "@chakra-ui/react";
import { Bell } from "lucide-react";

/**
 * The notifications bell in the header (spec 14.3). Empty until notifications come in
 * Phase 8: it opens a panel that says there are no new notifications.
 */
export function NotificationsBell({ labels }: { labels: { button: string; empty: string } }) {
  return (
    <Popover.Root positioning={{ placement: "bottom-end" }}>
      <Popover.Trigger asChild>
        <IconButton variant="ghost" size="lg" aria-label={labels.button}>
          <Bell />
        </IconButton>
      </Popover.Trigger>
      <Portal>
        <Popover.Positioner>
          <Popover.Content>
            <Popover.Body>
              <Popover.Title fontWeight="semibold" mb="2">
                {labels.button}
              </Popover.Title>
              <Text color="fg.muted">{labels.empty}</Text>
            </Popover.Body>
          </Popover.Content>
        </Popover.Positioner>
      </Portal>
    </Popover.Root>
  );
}
