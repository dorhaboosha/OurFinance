import { Skeleton } from "@chakra-ui/react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { requireUser } from "@/modules/auth/current-user";
import { getPartner } from "@/modules/members/members";
import { Placeholder } from "../placeholder";

// The partner's overview (spec 10), titled with their display name. Built in Phase 7.
export default function PartnerOverviewPage() {
  return (
    <Placeholder
      title={
        <Suspense fallback={<Skeleton as="span" display="inline-block" h="8" w="48" />}>
          <PartnerTitle />
        </Suspense>
      }
    />
  );
}

// Reads the session, so it streams in behind its own Suspense boundary.
async function PartnerTitle() {
  const user = await requireUser();
  const [partner, t] = await Promise.all([getPartner(user.key), getTranslations("pages")]);
  return t("partner", { name: partner.displayName });
}
