"use client";

import { Link } from "@chakra-ui/react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { latestListHref } from "./back-to-list";

/** From a transaction's page to the list as it was. */
export function BackToListLink() {
  const t = useTranslations("transactionDetails");
  const router = useRouter();
  return (
    <Link asChild color="brand" alignSelf="start" minH="11">
      <NextLink
        href="/transactions"
        onNavigate={(event) => {
          event.preventDefault();
          router.push(latestListHref());
        }}
      >
        {t("back")}
      </NextLink>
    </Link>
  );
}
