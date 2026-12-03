import { Container, Heading, Link, Skeleton, Stack, Text } from "@chakra-ui/react";
import NextLink from "next/link";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { type ReactNode, Suspense } from "react";
import { ItemsManager } from "@/components/items-manager";
import { appConfig } from "@/config/app.config";
import { requireUser } from "@/modules/auth/current-user";
import { listCategories } from "@/modules/categories/categories";
import { getMemberSettings } from "@/modules/members/members";
import { listPaymentMethods } from "@/modules/payment-methods/payment-methods";
import packageJson from "../../../../package.json";
import {
  createCategoryAction,
  createPaymentMethodAction,
  renameCategoryAction,
  renamePaymentMethodAction,
  setCategoryActiveAction,
  setPaymentMethodActiveAction,
} from "./actions";
import { DisplayNameForm } from "./display-name-form";
import { InactiveItems } from "./inactive-items";
import { NotificationsSwitch } from "./notifications-switch";
import { SignOutButton } from "./sign-out-button";

// Settings (spec 18). The page itself reads no data, so it renders at once; each part
// that does streams in behind its own Suspense boundary.
export default function SettingsPage() {
  const t = useTranslations("settings");

  return (
    <Container as="main" maxW="2xl" py={{ base: 6, md: 10 }}>
      <Stack gap="6">
        <Heading as="h1" size="2xl">
          {t("title")}
        </Heading>
        <SettingsSection id="profile" title={t("profile.heading")}>
          <Suspense fallback={<Skeleton h="20" />}>
            <Profile />
          </Suspense>
        </SettingsSection>
        <SettingsSection id="notifications" title={t("notifications.heading")}>
          <Suspense fallback={<Skeleton h="16" />}>
            <Notifications />
          </Suspense>
        </SettingsSection>
        <Suspense fallback={<Skeleton h="96" />}>
          <Lists />
        </Suspense>
        <SettingsSection id="about" title={t("about.heading")}>
          <Text>{t("about.body")}</Text>
          <Text color="fg.muted">{t("about.version", { version: packageJson.version })}</Text>
          {/* At least 44px high, to tap on a phone (spec 8.5). */}
          <Link asChild color="brand" minH="11" alignSelf="start">
            <NextLink href="/privacy">{t("about.privacy")}</NextLink>
          </Link>
        </SettingsSection>
        <SettingsSection id="account" title={t("account.heading")}>
          <Suspense fallback={<Skeleton h="12" />}>
            <Account />
          </Suspense>
        </SettingsSection>
      </Stack>
    </Container>
  );
}

/** A titled box; the title names the section for screen readers (role "region"). */
function SettingsSection({
  id,
  title,
  help,
  children,
}: {
  id: string;
  title: string;
  help?: string;
  children: ReactNode;
}) {
  return (
    <Stack
      as="section"
      aria-labelledby={`${id}-heading`}
      gap="4"
      borderWidth="1px"
      borderRadius="lg"
      p={{ base: "4", md: "6" }}
    >
      <Stack gap="1">
        <Heading as="h2" size="lg" id={`${id}-heading`}>
          {title}
        </Heading>
        {help && <Text color="fg.muted">{help}</Text>}
      </Stack>
      {children}
    </Stack>
  );
}

async function Profile() {
  const user = await requireUser();
  return (
    <DisplayNameForm
      displayName={user.displayName}
      maxLength={appConfig.limits.displayNameMaxLength}
    />
  );
}

async function Notifications() {
  const user = await requireUser();
  const settings = await getMemberSettings(user.key);
  return <NotificationsSwitch enabled={settings.notificationsEnabled} />;
}

/** The two category lists, the user's payment methods, and what was turned off. */
async function Lists() {
  const user = await requireUser();
  const t = await getTranslations("settings");
  const [categories, paymentMethods] = await Promise.all([
    listCategories(),
    listPaymentMethods(user.key),
  ]);
  const active = (items: typeof paymentMethods) => items.filter((item) => item.isActive);
  const inactive = (items: typeof paymentMethods) => items.filter((item) => !item.isActive);
  const categoryMax = appConfig.limits.categoryNameMaxLength;

  return (
    <>
      <SettingsSection
        id="expense-categories"
        title={t("expenseCategories.heading")}
        help={t("expenseCategories.help")}
      >
        <ItemsManager
          items={active(categories.EXPENSE)}
          ns="settings.expenseCategories"
          maxLength={categoryMax}
          create={createCategoryAction.bind(null, "EXPENSE")}
          rename={renameCategoryAction}
          setActive={setCategoryActiveAction}
        />
      </SettingsSection>
      <SettingsSection
        id="income-categories"
        title={t("incomeCategories.heading")}
        help={t("incomeCategories.help")}
      >
        <ItemsManager
          items={active(categories.INCOME)}
          ns="settings.incomeCategories"
          maxLength={categoryMax}
          create={createCategoryAction.bind(null, "INCOME")}
          rename={renameCategoryAction}
          setActive={setCategoryActiveAction}
        />
      </SettingsSection>
      <SettingsSection
        id="payment-methods"
        title={t("paymentMethods.heading")}
        help={t("paymentMethods.help")}
      >
        <ItemsManager
          items={active(paymentMethods)}
          ns="settings.paymentMethods"
          maxLength={appConfig.limits.paymentMethodNameMaxLength}
          create={createPaymentMethodAction}
          rename={renamePaymentMethodAction}
          setActive={setPaymentMethodActiveAction}
          showEmpty
        />
      </SettingsSection>
      <SettingsSection id="inactive" title={t("inactive.heading")} help={t("inactive.help")}>
        <InactiveItems
          groups={[
            {
              title: "expenseCategories",
              items: inactive(categories.EXPENSE),
              setActive: setCategoryActiveAction,
            },
            {
              title: "incomeCategories",
              items: inactive(categories.INCOME),
              setActive: setCategoryActiveAction,
            },
            {
              title: "paymentMethods",
              items: inactive(paymentMethods),
              setActive: setPaymentMethodActiveAction,
            },
          ]}
        />
      </SettingsSection>
    </>
  );
}

async function Account() {
  const user = await requireUser();
  const t = await getTranslations("settings.account");
  return (
    <Stack direction={{ base: "column", sm: "row" }} gap="3" justify="space-between">
      <Text alignSelf={{ sm: "center" }}>{t("signedInAs", { name: user.displayName })}</Text>
      <SignOutButton label={t("signOut")} />
    </Stack>
  );
}
