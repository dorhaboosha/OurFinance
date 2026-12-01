import { useTranslations } from "next-intl";
import { Placeholder } from "../placeholder";

// The shared overview (spec 11). Built in Phase 7.
export default function SharedOverviewPage() {
  const t = useTranslations("pages");
  return <Placeholder title={t("shared")} />;
}
