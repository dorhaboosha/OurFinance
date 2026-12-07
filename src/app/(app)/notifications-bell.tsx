"use client";

import {
  Box,
  Button,
  CloseButton,
  Heading,
  IconButton,
  Popover,
  Portal,
  Spinner,
  Stack,
  Text,
} from "@chakra-ui/react";
import { Bell } from "lucide-react";
import NextLink from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { reportRequest } from "@/components/connection/connection-state";
import { describeChanges, describeTransaction } from "@/modules/transactions/describe";
import {
  MARK_READ_MAX_IDS,
  type NotificationItem,
  type NotificationList,
} from "@/modules/notifications/types";
import { markNotificationsReadAction } from "./notification-actions";

/** What a notification says of the transaction (spec 14.2). Who did it is in its headline. */
const DETAILS = ["amountAgorot", "category", "date", "paymentMethod", "description"] as const;

/**
 * The bell in the header (spec 14.3): how many notifications are unread, and the list,
 * loaded when it opens. Opening it marks what it shows as read, by their ids: one that
 * comes in meanwhile stays new. The count is the server's, so it follows every refresh.
 */
export function NotificationsBell({ unread }: { unread: number }) {
  const t = useTranslations("notifications");
  const tHistory = useTranslations("transactionHistory");
  const format = useFormatter();
  const [shownUnread, setShownUnread] = useOptimistic(unread);
  const [, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  // Whether it's open, for a load that ends later.
  const openRef = useRef(false);
  // Which load is the latest: an earlier one that ends later is dropped.
  const loads = useRef(0);
  const [list, setList] = useState<NotificationList | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => new Date());
  // Closing because a notification's transaction was chosen leaves focus to its page.
  const [restoreFocus, setRestoreFocus] = useState(true);

  async function load() {
    const mine = ++loads.current;
    let loaded: NotificationList;
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      if (!response.ok) throw new Error(`GET /api/notifications: ${response.status}`);
      loaded = (await response.json()) as NotificationList;
    } catch {
      reportRequest(false);
      if (mine === loads.current) setFailed(true);
      return;
    }
    if (mine !== loads.current) return;
    setList(loaded);
    setNow(new Date());
    setFailed(false);
    // Closed before it loaded: nothing was shown.
    const ids = loaded.items.filter((item) => item.unread).map((item) => item.id);
    if (!openRef.current || ids.length === 0) return;
    startTransition(async () => {
      setShownUnread((count) => Math.max(0, count - ids.length));
      try {
        for (let start = 0; start < ids.length; start += MARK_READ_MAX_IDS) {
          await markNotificationsReadAction(ids.slice(start, start + MARK_READ_MAX_IDS));
        }
      } catch {
        reportRequest(false);
        // Not marked: they show as new again next time.
      }
    });
  }

  function onOpenChange(next: boolean) {
    setOpen(next);
    openRef.current = next;
    if (next) {
      setRestoreFocus(true);
      setFailed(false);
      void load();
    } else {
      // Read now: no longer new the next time the list opens, even before it reloads.
      setList(
        (current) =>
          current && {
            ...current,
            items: current.items.map((item) => ({ ...item, unread: false })),
          },
      );
    }
  }

  const nameOf = (key: string) => list?.names[key] ?? key;
  const fresh = list?.items.filter((item) => item.unread) ?? [];
  const earlier = list?.items.filter((item) => !item.unread) ?? [];

  function renderItem(item: NotificationItem) {
    const type = item.transaction.type;
    return (
      <Stack
        as="li"
        key={item.id}
        gap="0.5"
        p="3"
        borderRadius="md"
        bg={item.unread ? "bg.muted" : undefined}
      >
        <Text fontWeight={item.unread ? "bold" : "medium"}>
          {t("headline", {
            name: nameOf(item.actorKey),
            action: t(`actions.${item.action}`, { type }),
          })}
        </Text>
        <Text wordBreak="break-word">
          {describeTransaction(item.transaction, DETAILS, tHistory, nameOf)}
        </Text>
        {item.changes &&
          describeChanges(item.changes, tHistory, nameOf).map((line) => (
            <Text key={line} fontSize="sm" wordBreak="break-word">
              {line}
            </Text>
          ))}
        <Text fontSize="sm" color="fg.muted">
          {format.relativeTime(new Date(item.createdAt), now)}
        </Text>
        {item.status === "open" ? (
          <Button
            asChild
            variant="outline"
            size="sm"
            minH="11"
            alignSelf="start"
            mt="1"
            onClick={() => {
              setRestoreFocus(false);
              onOpenChange(false);
            }}
          >
            <NextLink href={`/transactions/${item.transactionId}`}>{t("open", { type })}</NextLink>
          </Button>
        ) : (
          <Text fontSize="sm" color="fg.muted">
            {t(item.status)}
          </Text>
        )}
      </Stack>
    );
  }

  // The name says what the badge shows, so a voice command or screen reader matches it.
  const label =
    shownUnread > 9
      ? t("bellMany")
      : shownUnread > 0
        ? t("bellUnread", { count: shownUnread })
        : t("bell");

  return (
    <Popover.Root
      open={open}
      onOpenChange={(details) => onOpenChange(details.open)}
      positioning={{ placement: "bottom-end" }}
      restoreFocus={restoreFocus}
      lazyMount
      unmountOnExit
    >
      <Popover.Trigger asChild>
        <IconButton variant="ghost" size="lg" aria-label={label} position="relative">
          <Bell />
          {shownUnread > 0 && (
            <Box
              as="span"
              aria-hidden
              data-testid="notification-count"
              position="absolute"
              top="1"
              insetEnd="1"
              display="flex"
              alignItems="center"
              justifyContent="center"
              minW="18px"
              h="18px"
              px="1"
              borderRadius="full"
              bg="red.600"
              color="white"
              fontSize="11px"
              fontWeight="bold"
              lineHeight="1"
            >
              {shownUnread > 9 ? "9+" : shownUnread}
            </Box>
          )}
        </IconButton>
      </Popover.Trigger>
      <Portal>
        <Popover.Positioner>
          <Popover.Content w="min(26rem, calc(100vw - 1rem))">
            <Popover.Header display="flex" alignItems="center" justifyContent="space-between">
              <Popover.Title fontWeight="semibold">{t("title")}</Popover.Title>
              <Popover.CloseTrigger asChild position="static">
                <CloseButton size="lg" aria-label={t("close")} />
              </Popover.CloseTrigger>
            </Popover.Header>
            <Popover.Body maxH="min(32rem, 70vh)" overflowY="auto" px="2" pt="0">
              {/* Also above a list from an earlier load: it may be out of date. */}
              {failed && (
                <Text color="fg.error" p="2">
                  {t("loadFailed")}
                </Text>
              )}
              {list === null ? (
                !failed && (
                  <Stack align="center" p="4">
                    <Spinner size="sm" />
                    <Text srOnly>{t("loading")}</Text>
                  </Stack>
                )
              ) : (
                <Stack gap="3">
                  <section aria-label={t("new")}>
                    {fresh.length === 0 ? (
                      <Text color="fg.muted" px="3" py="2">
                        {t("noNew")}
                      </Text>
                    ) : (
                      <Stack as="ul" listStyleType="none" gap="1">
                        {fresh.map(renderItem)}
                      </Stack>
                    )}
                  </section>
                  {earlier.length > 0 && (
                    <section aria-labelledby="notifications-earlier">
                      <Heading
                        as="h3"
                        id="notifications-earlier"
                        size="sm"
                        color="fg.muted"
                        px="3"
                        pb="1"
                      >
                        {t("earlier")}
                      </Heading>
                      <Stack as="ul" listStyleType="none" gap="1">
                        {earlier.map(renderItem)}
                      </Stack>
                    </section>
                  )}
                </Stack>
              )}
            </Popover.Body>
          </Popover.Content>
        </Popover.Positioner>
      </Portal>
    </Popover.Root>
  );
}
