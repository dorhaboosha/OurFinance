"use client";

import { Link } from "@chakra-ui/react";
import NextLink from "next/link";
import { useTranslations } from "next-intl";
import { useLatestListHref } from "./back-to-list";

/** From a transaction's page to the list as it was. */
export function BackToListLink() {
  const t = useTranslations("transactionDetails");
  const href = useLatestListHref();
  return (
    <Link asChild color="brand" alignSelf="start" minH="11">
      <NextLink href={href}>{t("back")}</NextLink>
    </Link>
  );
}
