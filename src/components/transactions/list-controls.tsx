"use client";

import { Box, Button, HStack, IconButton, Input, Link, Stack, Text } from "@chakra-ui/react";
import { ListFilter, Search, X } from "lucide-react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { type FormEvent, type ReactNode, useState, useTransition } from "react";
import { useCloseOnLeave } from "@/components/use-close-on-leave";
import { appConfig } from "@/config/app.config";
import { formatDate } from "@/lib/dates";
import {
  type ListQuery,
  inTab,
  isFiltered,
  listHref,
  withoutFilters,
} from "@/modules/transactions/list-query";
import type { FormOptions } from "@/modules/transactions/types";
import { useRememberList } from "./back-to-list";
import { FilterDialog } from "./filter-dialog";

type Props = {
  query: ListQuery;
  options: FormOptions;
  /** The `until` that also shows the next transactions; null when there are no more. */
  more: string | null;
  /** The transactions. */
  children: ReactNode;
};

/**
 * The tabs, search, filters and "show more" around the list (spec 12). Each only changes
 * the address; the server answers with the list for it. Replaced rather than added to the
 * history, so "back" leaves the screen instead of undoing filters one by one.
 */
export function ListControls({ query, options, more, children }: Props) {
  const t = useTranslations("transactionList");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [filtering, setFiltering] = useState(false);
  useCloseOnLeave(() => setFiltering(false));
  useRememberList(listHref(query));

  function show(next: ListQuery) {
    startTransition(() => router.replace(listHref(next), { scroll: false }));
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    show({ ...query, q, until: "" });
  }

  return (
    <Stack gap="4">
      <HStack as="nav" aria-label={t("tabs")} gap="0" borderBottomWidth="1px">
        {(["mine", "shared"] as const).map((tab) => {
          const current = query.tab === tab;
          const href = listHref(inTab(query, tab));
          return (
            <Link
              key={tab}
              asChild
              px="4"
              minH="11"
              display="inline-flex"
              alignItems="center"
              borderBottomWidth="3px"
              borderColor={current ? "brand" : "transparent"}
              color={current ? "brand" : "fg.muted"}
              fontWeight={current ? "semibold" : "normal"}
              textDecoration="none"
              _hover={{ color: "brand", textDecoration: "none" }}
            >
              <NextLink
                href={href}
                aria-current={current ? "page" : undefined}
                onNavigate={(event) => {
                  event.preventDefault();
                  if (!current) show(inTab(query, tab));
                }}
              >
                {t(tab)}
              </NextLink>
            </Link>
          );
        })}
      </HStack>

      <HStack gap="2">
        {/* A new field when the search changes elsewhere: cleared, or another address. */}
        <HStack asChild key={query.q} flex="1" minW="0" gap="2">
          <form role="search" onSubmit={search}>
            <Input
              type="search"
              name="q"
              defaultValue={query.q}
              aria-label={t("search")}
              placeholder={t("search")}
              maxLength={appConfig.limits.descriptionMaxLength}
              autoComplete="off"
              size="lg"
            />
            <IconButton type="submit" variant="outline" size="lg" aria-label={t("searchButton")}>
              <Search />
            </IconButton>
          </form>
        </HStack>
        <Button variant="outline" size="lg" onClick={() => setFiltering(true)}>
          <ListFilter aria-hidden />
          {t("filter")}
        </Button>
      </HStack>

      {isFiltered(query) && (
        <HStack justify="space-between" gap="2" bg="bg.muted" borderRadius="md" ps="4" py="1">
          <Text wordBreak="break-word" minW="0">
            <FilterSummary query={query} options={options} />
          </Text>
          <Button
            variant="ghost"
            size="lg"
            flexShrink={0}
            onClick={() => show(withoutFilters(query))}
          >
            <X aria-hidden />
            {t("clear")}
          </Button>
        </HStack>
      )}

      <Box aria-busy={pending} opacity={pending ? 0.5 : 1} transition="opacity 0.15s">
        {children}
      </Box>

      {more && (
        <Button
          size="lg"
          variant="outline"
          alignSelf="center"
          loading={pending}
          loadingText={t("loading")}
          onClick={() => show({ ...query, until: more })}
        >
          {t("more")}
        </Button>
      )}

      {filtering && (
        <FilterDialog
          query={query}
          options={options}
          onApply={show}
          onClose={() => setFiltering(false)}
        />
      )}
    </Stack>
  );
}

/** What the list is filtered by, in words: also after opening a link that filters it. */
function FilterSummary({ query, options }: { query: ListQuery; options: FormOptions }) {
  const t = useTranslations("transactionFilters");
  const nameOf = (list: { id: string; name: string }[], id: string) =>
    list.find((item) => item.id === id)?.name;
  const from = query.from && formatDate(query.from);
  const to = query.to && formatDate(query.to);
  return [
    query.q && t("textSummary", { text: query.q }),
    from && to && t("between", { from, to }),
    from && !to && t("since", { from }),
    to && !from && t("upTo", { to }),
    query.type && t("categoriesOf", { type: query.type }),
    nameOf(options.categories, query.category),
    query.scope && t(query.scope === "SHARED" ? "shared" : "personal"),
    nameOf(options.paymentMethods, query.method),
  ]
    .filter(Boolean)
    .join(" · ");
}
