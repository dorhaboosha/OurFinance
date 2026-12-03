import { Box, HStack, IconButton, Link, Text } from "@chakra-ui/react";
import { Settings } from "lucide-react";
import NextLink from "next/link";
import { getTranslations } from "next-intl/server";
import { NotificationsBell } from "./notifications-bell";

// The bar at the top of every signed-in page (spec 8.2): the app's name and logo, the
// notifications bell and the settings icon.
export async function AppHeader() {
  const t = await getTranslations();

  return (
    <Box
      as="header"
      borderBottomWidth="1px"
      px={{ base: "2", md: "6" }}
      h="14"
      // In the app added to an iPhone's home screen, iOS softly blurs the area just below
      // the status bar; a little room above keeps the header out of it (as in OurBasket).
      css={{ "@media (display-mode: standalone)": { marginTop: "1rem" } }}
    >
      <HStack justify="space-between" h="full" gap="2">
        <Link
          asChild
          minH="11"
          px="2"
          gap="2"
          textDecoration="none"
          _hover={{ textDecoration: "none" }}
        >
          <NextLink href="/">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG, nothing to optimize */}
            <img src="/icon.svg" alt="" width={28} height={28} />
            <Text as="span" fontWeight="bold" fontSize="xl" color="brand">
              {t("app.name")}
            </Text>
          </NextLink>
        </Link>
        <HStack gap="1">
          <NotificationsBell
            labels={{ button: t("header.notifications"), empty: t("header.noNotifications") }}
          />
          <IconButton asChild variant="ghost" size="lg" aria-label={t("header.settings")}>
            <NextLink href="/settings">
              <Settings />
            </NextLink>
          </IconButton>
        </HStack>
      </HStack>
    </Box>
  );
}
