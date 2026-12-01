// Non-secret application settings (spec 8.3). Secrets and user emails live in environment
// variables (see .env.example). UI text lives in messages/<locale>.json.

export type UserConfig = {
  /** Stable id (the member's key). The email comes from env var USER_EMAIL_<KEY in upper case>. */
  key: string;
  /** Default display name, until the user changes it in settings. */
  displayName: string;
};

export type TransactionType = "EXPENSE" | "INCOME";

export type AppConfig = {
  locale: string;
  /** BCP 47 tag for date/number formatting and the Chakra (Ark UI) locale. */
  intlLocale: string;
  direction: "rtl" | "ltr";
  /** "Today" and "this month" are always in this time zone, never the server's (spec 4.5). */
  timeZone: string;
  /** Main brand color: theme, browser toolbar and installed-app color. */
  themeColor: string;
  /** themeColor, darker: hovered buttons. Also 4.5:1 with white text. */
  themeHoverColor: string;
  users: readonly UserConfig[];
  /**
   * Created by the database seed, in this order (spec 6.1). Each key's Hebrew name is
   * messages: categories.<expense|income>.<key>.
   */
  defaultCategories: Readonly<Record<TransactionType, readonly string[]>>;
  limits: {
    /** Per transaction, in agorot: 0.01 ₪ to 1,000,000 ₪ (spec 4.4). */
    amountMinAgorot: number;
    amountMaxAgorot: number;
    /** The earliest transaction date, YYYY-MM-DD (spec 4.5). The latest is today. */
    minTransactionDate: string;
    /** After trimming (spec 4.6, 6.2, 7.2, 3.5). */
    descriptionMaxLength: number;
    categoryNameMaxLength: number;
    paymentMethodNameMaxLength: number;
    displayNameMaxLength: number;
  };
};

export const appConfig = {
  locale: "he",
  intlLocale: "he-IL",
  direction: "rtl",
  timeZone: "Asia/Jerusalem",
  themeColor: "#b45309",
  themeHoverColor: "#92400e",
  users: [
    { key: "dor", displayName: "דור" },
    { key: "maayan", displayName: "מעיין" },
  ],
  defaultCategories: {
    EXPENSE: [
      "rent",
      "electricity",
      "water",
      "gas",
      "groceries",
      "household",
      "bus",
      "diningOut",
      "subscriptions",
      "clothing",
      "other",
    ],
    INCOME: ["salary", "babysitting", "gifts", "refunds", "other"],
  },
  limits: {
    amountMinAgorot: 1,
    amountMaxAgorot: 100_000_000,
    minTransactionDate: "2020-01-01",
    descriptionMaxLength: 200,
    categoryNameMaxLength: 40,
    paymentMethodNameMaxLength: 40,
    displayNameMaxLength: 20,
  },
} as const satisfies AppConfig;

export function getUserConfig(key: string): UserConfig | undefined {
  return appConfig.users.find((user) => user.key === key);
}
