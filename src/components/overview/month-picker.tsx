"use client";

import { Box, Button, HStack, IconButton, Stack, Text } from "@chakra-ui/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useOptimistic, useTransition } from "react";
import { localDate } from "@/lib/dates";
import { type Month, addMonths, formatMonth, monthOf } from "@/lib/months";
import { FIRST_MONTH, monthHref } from "@/modules/overview/month";

type Props = {
  month: Month;
  /** This month, in Israel. */
  current: Month;
  /** What the month shows. */
  children: ReactNode;
};

/**
 * The month an overview shows (spec 9.3), kept in the address. Replaced rather than added
 * to the history, so "back" leaves the screen. The month's name changes at once, so
 * several clicks in a row add up; what it shows follows.
 */
export function MonthPicker({ month, current, children }: Props) {
  const t = useTranslations("monthPicker");
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(month);

  // A page left open into a new month still has the old one as `current`. Going to that
  // month must name it, as the address without a month now shows the new one.
  const today = () => monthOf(localDate());

  function show(
    next: Month,
    href = monthHref(pathname, next, today() === current ? current : null),
  ) {
    startTransition(() => {
      setShown(next);
      router.replace(href, { scroll: false });
    });
  }

  return (
    <Stack gap="5">
      <HStack as="section" aria-label={t("label")} gap="1">
        <IconButton
          variant="outline"
          size="lg"
          aria-label={t("previous")}
          disabled={shown <= FIRST_MONTH}
          onClick={() => show(addMonths(shown, -1))}
        >
          <ChevronRight />
        </IconButton>
        {/* As wide as the longest month, so the arrows stay under the finger. */}
        <Box aria-live="polite" w="36" textAlign="center">
          <Text fontWeight="semibold" fontSize="lg" lineHeight="short">
            {formatMonth(shown)}
          </Text>
          <Text color="fg.muted" fontSize="sm">
            {t("number", { number: Number(shown.slice(5)) })}
          </Text>
        </Box>
        <IconButton
          variant="outline"
          size="lg"
          aria-label={t("next")}
          disabled={shown >= current}
          onClick={() => show(addMonths(shown, 1))}
        >
          <ChevronLeft />
        </IconButton>
        {shown !== current && (
          <Button variant="ghost" size="lg" px="3" onClick={() => show(today(), pathname)}>
            {t("current")}
          </Button>
        )}
      </HStack>
      <Box aria-busy={pending} opacity={pending ? 0.5 : 1} transition="opacity 0.15s">
        {children}
      </Box>
    </Stack>
  );
}
