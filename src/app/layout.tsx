import type { Metadata, Viewport } from "next";
import { Heebo } from "next/font/google";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Provider } from "@/components/provider";
import { Toaster } from "@/components/toaster";
import { appConfig } from "@/config/app.config";
import "./touch-targets.css";

const heebo = Heebo({
  variable: "--font-heebo",
  subsets: ["hebrew", "latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("app");
  return {
    title: t("name"),
    description: t("description"),
  };
}

export const viewport: Viewport = {
  themeColor: appConfig.themeColor,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const t = useTranslations("toast");
  return (
    <html lang={appConfig.locale} dir={appConfig.direction} className={heebo.variable}>
      <body>
        <NextIntlClientProvider>
          <Provider locale={appConfig.intlLocale}>
            {children}
            <Toaster closeLabel={t("close")} />
          </Provider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
