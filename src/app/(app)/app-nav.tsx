"use client";

import { Box, Flex, HStack, Link, Text } from "@chakra-ui/react";
import { ReceiptText, User, UserRound, Users, type LucideIcon } from "lucide-react";
import NextLink from "next/link";
import { usePathname } from "next/navigation";

type ItemKey = "personal" | "partner" | "shared" | "transactions";

export type NavLabels = {
  label: string;
  /** Full names, for the top navigation on computers. */
  full: Record<ItemKey, string>;
  /** Short names, for the bottom bar on phones. */
  short: Record<ItemKey, string>;
};

const ITEMS: { href: string; key: ItemKey; icon: LucideIcon }[] = [
  { href: "/", key: "personal", icon: User },
  { href: "/partner", key: "partner", icon: UserRound },
  { href: "/shared", key: "shared", icon: Users },
  { href: "/transactions", key: "transactions", icon: ReceiptText },
];

function isCurrent(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The four main screens (spec 8.1, 8.2): a bar at the top on computers, a bar at the
 * bottom of the screen on phones, never both. Both are rendered; CSS shows one, so only
 * one is ever in the accessibility tree. Settings is not here: it is in the header.
 */
export function AppNav({ labels }: { labels: NavLabels }) {
  const pathname = usePathname();

  return (
    <>
      <Box
        as="nav"
        aria-label={labels.label}
        display={{ base: "none", md: "block" }}
        borderBottomWidth="1px"
        px="6"
      >
        <HStack gap="1" py="1">
          {ITEMS.map(({ href, key, icon: Icon }) => {
            const current = isCurrent(pathname, href);
            return (
              <Link
                key={href}
                asChild
                display="flex"
                alignItems="center"
                gap="2"
                minH="11"
                px="3"
                borderRadius="md"
                fontWeight={current ? "semibold" : "normal"}
                bg={current ? "brand" : "transparent"}
                color={current ? "white" : "fg"}
                textDecoration="none"
                _hover={{ bg: current ? "brand" : "bg.muted", textDecoration: "none" }}
              >
                <NextLink href={href} aria-current={current ? "page" : undefined}>
                  <Icon size={18} aria-hidden />
                  {labels.full[key]}
                </NextLink>
              </Link>
            );
          })}
        </HStack>
      </Box>

      <Flex
        as="nav"
        aria-label={labels.label}
        display={{ base: "flex", md: "none" }}
        position="fixed"
        insetX="0"
        bottom="0"
        zIndex="sticky"
        bg="bg"
        borderTopWidth="1px"
        // Above the iPhone's home indicator, and clear of a notch held sideways.
        css={{
          paddingBottom: "env(safe-area-inset-bottom)",
          paddingLeft: "env(safe-area-inset-left)",
          paddingRight: "env(safe-area-inset-right)",
        }}
      >
        {ITEMS.map(({ href, key, icon: Icon }) => {
          const current = isCurrent(pathname, href);
          return (
            <Link
              key={href}
              asChild
              flex="1"
              minW="0"
              minH="14"
              display="flex"
              flexDirection="column"
              alignItems="center"
              justifyContent="center"
              gap="0.5"
              px="1"
              color={current ? "brand" : "fg.muted"}
              fontWeight={current ? "semibold" : "normal"}
              textDecoration="none"
              _hover={{ textDecoration: "none" }}
            >
              <NextLink
                href={href}
                aria-current={current ? "page" : undefined}
                // The short name is what shows; the full one is what a screen reader says.
                aria-label={labels.full[key]}
              >
                <Icon size={22} aria-hidden strokeWidth={current ? 2.5 : 2} />
                <Text as="span" fontSize="xs" maxW="full" truncate>
                  {labels.short[key]}
                </Text>
              </NextLink>
            </Link>
          );
        })}
      </Flex>
    </>
  );
}
