import { useTranslations } from "next-intl";
import { Placeholder } from "./placeholder";

// The personal overview (spec 9), the main screen after signing in. Built in Phase 7.
export default function PersonalOverviewPage() {
  const t = useTranslations("pages");
  return <Placeholder title={t("personal")} />;
}
