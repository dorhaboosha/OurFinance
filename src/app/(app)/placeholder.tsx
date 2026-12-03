import { Container, Heading, Stack, Text } from "@chakra-ui/react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

/** A main screen not built yet: its heading, and a note that it is coming (Phases 5–7). */
export function Placeholder({ title }: { title: ReactNode }) {
  const t = useTranslations("pages");
  return (
    <Container as="main" maxW="4xl" py={{ base: 6, md: 10 }}>
      <Stack gap="3">
        <Heading as="h1" size="2xl">
          {title}
        </Heading>
        <Text color="fg.muted">{t("comingSoon")}</Text>
      </Stack>
    </Container>
  );
}
