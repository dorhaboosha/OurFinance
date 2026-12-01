import { useTranslations } from "next-intl";
import { Placeholder } from "../placeholder";

// All transactions (spec 12). Built in Phase 6.
export default function TransactionsPage() {
  const t = useTranslations("pages");
  return <Placeholder title={t("transactions")} />;
}
