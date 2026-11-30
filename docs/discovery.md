# Phase 0 --- דוח Discovery

> תאריך: 2026-11-29 · מבוסס על `OurFinanceSpec.md` גרסה 2.0.
> **סטטוס: אושר (2026-11-30).** כל ההחלטות שסומנו **[לאישור]** אושרו ונרשמו ביומן
> ההחלטות בספק (סעיף 32). Phase 1 יתחיל רק כשהמשתמש יורה על כך.

## 1. סיכום

-   הספק ישים עם הסטאק של OurBasket. אין חסם טכני.
-   **ממצא שמשנה את מודל הנתונים:** את המשתמשים "דור" ו"מעיין" כדאי להחזיק בטבלה
    משלנו (`member`), נפרדת מטבלת המשתמשים של Better Auth. זה פותר שלוש בעיות
    בבת אחת (סעיף 4):
    -   המידע הפיננסי לא נמחק כשמחליפים כתובת מייל.
    -   אפשר לבחור את מעיין כמי ששילמה גם לפני שהיא התחברה אי פעם.
    -   ההתחברות של OurBasket נשארת כמו שהיא.
-   **גרפים:** Recharts, שעליה בנויה `@chakra-ui/charts`, עובדת בעברית ו-RTL עם
    שלוש התאמות. נבדק בניסוי (סעיף 5).
-   **תאריכים:** `temporal-polyfill`, כמו ב-OurCalendar (סעיף 6).
-   **גרסאות:** Prisma 8 ו-TypeScript 7 כבר יצאו (Prisma עדיין RC), ונשארים עם
    Prisma 7 ו-TypeScript 5.9, כמו בשני הפרויקטים (סעיף 3).
-   שלוש ההחלטות הפתוחות בספק נסגרות בדוח הזה.

## 2. מצב הפרויקט

-   הריפו `github.com/dorhaboosha/OurFinance` (ציבורי) מכיל את
    `OurFinanceSpec.md`, `.gitignore`, `.gitattributes`, `.env.example` ואת הדוח
    הזה. אין קוד.
-   `main` מוגן ב-ruleset "Protect main": אין מחיקה, אין force push, חובה PR עם 0
    אישורים. Dependabot alerts, Secret scanning ו-Push protection פעילים, ו-branches
    נמחקים אוטומטית אחרי מיזוג.
-   סביבת הפיתוח: Node.js 24.12, npm 11.7, Docker 28, Windows 11. GitHub CLI לא
    מותקן; פעולות ב-GitHub נעשות באתר.

## 3. גרסאות

**הכלל:** מעדיפים את הגרסאות שכבר עובדות ב-OurBasket. גרסה חדשה יותר נבחרת רק אם
היא בת שבועיים לפחות בתחילת Phase 1, כמו בשני הפרויקטים. הגרסאות ייבדקו שוב
בתחילת Phase 1 וייקבעו ב-`package.json`.

| חבילה | OurBasket | OurCalendar | האחרונה ב-npm (2026-11-29) | מוצע |
|---|---|---|---|---|
| next / eslint-config-next | 16.4.6 | 16.4.6 | 16.4.6 | 16.4.6 |
| react / react-dom | 19.3.1 | 19.3.0 | 19.3.1 | 19.3.1 |
| @chakra-ui/react | 3.38.0 | 3.37.0 | 3.38.0 | 3.38.0 |
| @chakra-ui/charts | --- | --- | 3.38.0 (2026-11-03) | 3.38.0 |
| recharts | --- | --- | 3.11.3 (היום) | 3.10.1 (יולי; 3.11 צעירה משבועיים) |
| better-auth | 1.7.23 | 1.7.13 | 1.7.29 (אתמול) | 1.7.25 (2026-11-14) |
| prisma / @prisma/client / adapter-pg | 7.10.1 | 7.10.1 | 8.0.0-rc.36 (RC) / 7.10.1 | 7.10.1 |
| next-intl | 4.15.0 | 4.14.9 | 4.16.2 | 4.15.1 |
| zod | --- | 4.6.7 | 4.6.7 | 4.6.7 |
| temporal-polyfill | --- | 1.0.6 | 1.0.9 (היום) | 1.0.8 |
| pusher / pusher-js | 5.3.4 / 8.6.0 | --- | 5.3.4 / 8.6.0 | 5.3.4 / 8.6.0 |
| lucide-react | 1.65.0 | --- | 1.84.0 | 1.73.0 |
| vitest | 5.1.0 | 5.0.5 | 5.1.2 | 5.1.0 |
| @playwright/test | 1.65.0 | 1.64.1 | 1.65.1 | 1.65.x |
| @axe-core/playwright | 4.14.0 | 4.14.0 | 4.14.1 | 4.14.0 |
| typescript | 5.x | 5.x | **7.0.2** | 5.9 |
| eslint | 9 | 9 | 10 | 9 |

-   **TypeScript 7 ו-ESLint 10:** לא עכשיו. TypeScript 7 לא נבדק מול Next.js 16,
    ו-ESLint 10 עדיין לא נתמך בתוספים של `eslint-config-next`. כך הוחלט גם
    ב-OurBasket.
-   `overrides` לתיקוני `npm audit` (כמו בשני הפרויקטים) ייבדקו מחדש ב-Phase 1, אחרי
    ההתקנה.
-   **לא נדרשות:** `@dnd-kit` (אין גרירה), `pdf-lib` (אין ייצוא), ו-
    `rrule-temporal` (אין חזרתיות).

## 4. התחברות ושורת משתמש קבועה

### 4.1 הבעיה

ב-OurBasket ה-hook `assignConfigKey` (`src/modules/auth/hooks.ts`) **מוחק** את
שורת המשתמש הישנה כשכתובת המייל של אותו מפתח מוחלפת ב-`.env`. ההסבר בקוד: "the
list itself isn't tied to users, so nothing else is lost". כאן כל תנועה קשורה
למשתמש, ולכן מחיקה כזו הייתה מוחקת מידע פיננסי (או נכשלת על Foreign Keys).

Better Auth יוצר שורת `user` חדשה כשמתחברים עם חשבון Google שהוא לא מכיר. אין לו
דרך מובנית "לאמץ" שורה קיימת עם כתובת אחרת, ו-hook שמנסה לעשות את זה הוא עקיפה
שבירה.

### 4.2 הפתרון המוצע **[לאישור]**

**שתי טבלאות נפרדות:**

-   **`member`**: הישות העסקית. שורה אחת לכל משתמש בקובץ התצורה, והמפתח הראשי הוא
    המפתח עצמו (`dor` / `maayan`). השורות נוצרות ב-seed ולא נמחקות לעולם. כאן נשמרים
    שם התצוגה וההגדרה של ההתראות. **כל** הטבלאות העסקיות מפנות ל-`member.key`:
    תנועות, אמצעי תשלום, היסטוריה והתראות.
-   **`user`** (Better Auth): רק התחברות, בדיוק כמו ב-OurBasket, כולל `configKey`,
    שלוש שכבות ההרשאה, וגם המחיקה של שורה ישנה. עכשיו המחיקה הזו לא מזיקה, כי שום
    טבלה עסקית לא מפנה ל-`user`.
-   `getCurrentUser` מחזיר את `member` לפי ה-`configKey` של ה-session, אחרי בדיקת
    ה-allowlist, כמו היום.

**מה זה פותר:**

-   החלפת כתובת מייל: נוצרת שורת `user` חדשה עם אותו `configKey`, וכל המידע של
    `member` נשאר.
-   מעיין קיימת כ-`member` מה-seed. אפשר להציג את הסקירה שלה (ריקה) ולבחור אותה
    כמי ששילמה, ברגע שיש לה אמצעי תשלום.
-   קוד ההתחברות של OurBasket מועתק כמעט בלי שינוי.

**מה ה-seed מכניס לקוד:** רק המפתחות ושמות ברירת המחדל מ-`app.config.ts` ("דור",
"מעיין"), שכבר ציבוריים בשני הפרויקטים. בלי כתובות מייל.

**שינוי בספק:** סעיף 21.1 (במקום שדות על טבלת `user`), Foreign Keys בסעיפים
21.3--21.6, וסגירת ההחלטה הפתוחה הראשונה.

### 4.3 Rate limiting

ב-Better Auth 1.7 ה-rate limiting מופעל כברירת מחדל ב-Production
(`rateLimit.enabled ?? isProduction`), והאחסון יכול להיות `"memory"`, `"database"`
או `"secondary-storage"`. ב-Vercel כל פונקציה רצה במופע משלה, ולכן `"memory"` לא
אפקטיבי. **מוצע:** `storage: "database"`, עם טבלת `rateLimit` במיגרציה. ב-OurBasket
זה לא הוגדר, כלומר הוא רץ בזיכרון.

## 5. גרפים

### 5.1 הניסוי

הגרף של הסקירה האישית (עמודות מקובצות של הכנסות והוצאות, 12 חודשים, תוויות בעברית
וסכומים ב-₪) הוצג בדף עם `dir="rtl"`, עם Recharts 3.10.1 ו-React 19.3.1, וצולם
ב-Edge דרך Playwright, בכמה גרסאות.

### 5.2 ממצאים

| גרסה | תוצאה |
|---|---|
| ברירת מחדל בתוך `dir="rtl"` | החודשים משמאל לימין (ינואר בצד שמאל), וציר ה-Y בצד שמאל. |
| `XAxis reversed` ו-`YAxis orientation="right"`, בתוך `dir="rtl"` | הסדר נכון, אבל **המספרים של ציר ה-Y נכנסים לתוך הגרף**. ה-SVG יורש את הכיוון, וה-`text-anchor` מתהפך. |
| אותו דבר, אבל הגרף עטוף ב-`dir="ltr"` | **תקין:** החודשים מימין לשמאל (החודש הנוכחי משמאל), ציר ה-Y מימין, המספרים מחוץ לגרף, המקרא בסדר. |
| ה-Tooltip המובנה בתוך `dir="ltr"` | ה-₪ "קופץ" ליד השם ("₪הוצאות : 13,100"). צריך Tooltip משלנו עם `dir="rtl"`; `@chakra-ui/charts` נותנת רכיב Tooltip להתאמה. |
| 12 חודשים ב-340px | צפוף מדי לקריאה. |

### 5.3 ההחלטה המוצעת **[לאישור]**

-   `@chakra-ui/charts` (3.38.0) עם Recharts 3.10.1.
-   **שלוש ההתאמות:** הגרף עטוף ב-`dir="ltr"`, `XAxis reversed`, ו-
    `YAxis orientation="right"`. בנוסף, Tooltip ומקרא משלנו ב-`dir="rtl"`, עם הסכומים
    בפורמט של ספק 4.4.
-   **בטלפון:** גלילה אופקית בתוך המיכל. היא מתחילה מהחודשים האחרונים, כי בצד
    שמאל, שבו הגלילה מתחילה ב-`ltr`, נמצא החודש הנוכחי. החלופה היא להציג 6
    חודשים בכל פעם בטלפון, עם מעבר ל-6 החודשים הקודמים, כך שכל 12 החודשים זמינים
    בשתי הדרכים. הבחירה תיעשה ב-Phase 7 לפי מה שנראה טוב יותר במכשיר.
-   **נגישות:** לכל גרף טבלה חלופית לקוראי מסך (חודש, הכנסות, הוצאות).
-   כל ההתאמות ברכיב גרף אחד משותף (`src/components/charts/`), כך שאף מסך לא מטפל
    בכיוון בעצמו.

## 6. תאריכים

-   **`temporal-polyfill`**, כמו ב-OurCalendar (`src/modules/events/time.ts`). אין
    צורך ב-date-fns. **[לאישור]**
-   **תאריך תנועה:** `Temporal.PlainDate` בקוד, `date` ב-Postgres. Prisma מחזירה
    עמודת `@db.Date` כ-`Date` בחצות UTC; ההמרה תמיד דרך פונקציה אחת בלבד (`YYYY-MM-DD`
    בלי אזור זמן), כדי שלא ייווצר הפרש של יום.
-   **"היום" ו"החודש הנוכחי":** תמיד `Temporal.Now.plainDateISO("Asia/Jerusalem")`,
    בשרת ובלקוח. לא `new Date()`, שמשתמש באזור הזמן של השרת (UTC ב-Vercel).
-   **גבולות חודש:** `PlainYearMonth`. חודש בשאילתה הוא `transactionDate >= היום
    הראשון` וגם `< היום הראשון של החודש הבא`. אין שעות ולכן אין שעון קיץ, אבל בודקים
    גם סוף חודש ושנה מעוברת.
-   **מועדים** (יצירה, עדכון, היסטוריה, התראות): `timestamptz`, ומוצגים לפי
    `Asia/Jerusalem` דרך `Intl.DateTimeFormat("he-IL")`.

## 7. מודל נתונים --- עדכונים מוצעים לספק

| טבלה | עיקר |
|---|---|
| `member` | `key` (PK: `dor` / `maayan`), `displayName` (nullable = ברירת המחדל מהתצורה), `notificationsEnabled`, `createdAt`, `updatedAt`. נוצרת ב-seed, לא נמחקת. |
| `user`, `session`, `account`, `verification`, `rateLimit` | Better Auth. ב-`user` יש `configKey`. אין Foreign Keys עסקיים אליהן. |
| `category` | כמו בספק 21.2. |
| `payment_method` | `memberKey` במקום `userId`. ייחודיות (`memberKey`, `normalizedName`) וגם (`id`, `memberKey`). |
| `transaction` | `ownerKey`, `paidByKey`, `createdByKey`, `deletedByKey` → `member.key`. |
| `transaction_audit_event` | `actorKey` → `member.key`. |
| `notification` | `recipientKey`, `actorKey` → `member.key`. |
| `data_state` | כמו בספק 21.7. |

### 7.1 אילוצים

-   **CHECK** (ב-SQL ידני במיגרציה, כמו ב-OurBasket; Prisma לא משווה CHECK ולכן לא
    מוחקת אותם): בעלות לפי סיווג (`PERSONAL` ⇔ `ownerKey IS NOT NULL AND ownerKey =
    paidByKey`, `SHARED` ⇔ `ownerKey IS NULL`; בלי `IS NOT NULL` השוואה ל-NULL
    מחזירה NULL, ו-CHECK מעביר אותה), סכום 1--100,000,000 אגורות, תאריך לא לפני 2020-01-01, תיאור
    ושמות לא ריקים ובאורך המותר, `version >= 1`, שורה יחידה ב-`data_state`.
-   **Foreign Keys מורכבים** (`categoryId`, `type`) ו-(`paymentMethodId`,
    `paidByKey`): חייבים להיות מוגדרים ב-`schema.prisma`. אם מוסיפים אותם רק ב-SQL,
    Prisma רואה בהם הבדל ומוחקת אותם במיגרציה הבאה. Prisma תומכת ב-relation על כמה
    שדות שמפנה ל-`@@unique`. **סיכון:** `paidByKey` משתתף בשני relations (ל-`member`
    ול-`payment_method`), וצריך לוודא שזה עובר את הוולידציה של Prisma 7. אם לא:
    trigger ב-Postgres, כמו ההגנה על "כללי" ב-OurBasket, ובדיקת אינטגרציה שכותבת ישירות
    למסד. ייבדק בתחילת Phase 2.

### 7.2 נראות ושאילתות

-   **מודול אחד** (`src/modules/transactions/visibility.ts`) בונה את תנאי ה-`where`
    לכל שאילתה שמחזירה תנועות בודדות: התנועות האישיות שלי, או משותפות, ואף פעם לא
    אישיות של השני. פרטי תנועה, רשימות, חיפוש והיסטוריה עוברים דרכו.
-   **הסיכומים** (`src/modules/overview`) הם המקום היחיד שקורא תנועות אישיות של השני,
    ותמיד כ-`groupBy` לפי קטגוריה וחודש, בלי מזהים או תיאורים.
-   בדיקת אינטגרציה אחת עוברת על כל הפעולות שמחזירות תנועות ומוודאת שאף אחת לא מחזירה
    תנועה אישית של השני.

### 7.3 כתיבה

-   יצירה, עריכה, מחיקה והמרה ב-Transaction אחת: נעילת התנועה (`FOR UPDATE`) ובדיקת
    `version`, כתיבה, אירוע היסטוריה, התראה (אם ההתראות מופעלות אצל השני),
    ו-`data_state.revision += 1` אחרון. סדר הנעילות קבוע; לקח מ-OurBasket, שבו סדר
    הפוך גרם ל-deadlock.
-   אירוע Pusher נשלח ב-`after()`, אחרי שה-Transaction הסתיים.

## 8. ארכיטקטורה

כמו OurBasket: `src/app` לנתיבים, `src/components` לרכיבים, `src/modules/<תחום>`
ללוגיקה העסקית, `src/config/app.config.ts`, `messages/he.json`, `prisma/`.

-   `src/modules`: `auth`, `members`, `categories`, `payment-methods`,
    `transactions` (כולל `visibility`, `ownership`, `amount`, `dates`), `overview`,
    `audit`, `notifications`, `realtime`, `connection`.
-   **ממוחזר כמעט כמו שהוא:**
    -   מ-OurBasket: `auth` (allowlist, hooks, `current-user`), `realtime` (שרת,
        ערוץ, הרכיב בצד הלקוח), `names.ts`, בדיקת הניגודיות, האייקונים מהלוגו,
        `vercel-build.mjs` ומבנה הבדיקות.
    -   מ-OurCalendar: `connection-state`, הרענון עם הניסיון החוזר, כותרות האבטחה,
        `touch-targets.css`, `backup-db.mjs` ו-`docs/operations.md`.
-   **שילוב של שני המנגנונים:** ב-OurBasket הרענון (Pusher, `visibilitychange`,
    `online`) נמצא ברכיב `Realtime`, וההודעה בודקת רק `navigator.onLine`. ב-OurCalendar
    ההודעה מבוססת על בקשות שנכשלו. כאן מחברים את שניהם: `Realtime` של OurBasket מדווח
    ל-`connection-state` של OurCalendar.

## 9. סיכונים

| סיכון | הסתברות | טיפול |
|---|---|---|
| Foreign Key מורכב עם שדה ששייך לשני relations לא נתמך ב-Prisma 7 | בינונית | trigger + בדיקת אינטגרציה (7.1). |
| דליפה של תנועה אישית של השני דרך שאילתה חדשה | נמוכה, אבל חמורה | מודול נראות יחיד + בדיקה שעוברת על כל הפעולות (7.2). |
| גרף לא קריא בטלפון | בינונית | גלילה או 6 חודשים, לפי בדיקה במכשיר (5.3). |
| הפרש של יום בתאריכים (UTC מול שעון ישראל) | בינונית | Temporal ופונקציית המרה אחת, עם בדיקות סביב חצות (6). |
| Cache Components משאיר מסך עם נתונים ישנים | ידועה מ-OurBasket | כל מסך מחליף את ה-state כשמגיעים נתונים חדשים (ספק 15.3). |
| Neon Free שומר רק 6 שעות היסטוריה | ודאית | `db:backup` חודשי ולפני מיגרציות (ספק 27). |
| Safe Browsing מסמן את האתר החדש | נמוכה | דף כניסה עם הסבר ו-`/privacy` מהיום הראשון. |

## 10. תוכנית שלבים

כל שלב ב-branch משלו ו-PR עם CI ירוק. בסוף כל שלב: עדכון יומן ההחלטות ובדיקה ידנית
קצרה.

1.  **הקמת הפרויקט:** `create-next-app` 16.4.6, הגרסאות מסעיף 3, Chakra עם RTL
    ו-Theme (`#b45309`), next-intl, `app.config.ts`, כותרות אבטחה,
    `touch-targets.css`, Prettier, ESLint, Vitest (projects: unit / integration),
    Playwright (פורט 3300, מחשב וטלפון, כישלון על שגיאות בקונסול, axe), CI ב-GitHub
    Actions, ודף בית זמני. בסוף: CI כבדיקת חובה ב-ruleset.
2.  **תשתית נתונים:** Docker Compose (פורט 5438, `ourfinance` ו-`ourfinance_test`),
    Prisma 7 עם `adapter-pg`, כל הטבלאות מסעיף 7, CHECK ו-Foreign Keys מורכבים (או
    triggers), ו-seed בטוח להרצה חוזרת (`member`, קטגוריות, `data_state`). בדיקות
    אינטגרציה לאילוצים.
3.  **התחברות:** Better Auth כמו ב-OurBasket, `getCurrentUser` → `member`, rate limit
    במסד הנתונים, דף כניסה עם הסבר, `/privacy`, ופרויקט Google Cloud עם לקוח לפיתוח.
4.  **מעטפת והגדרות:** כותרת, ניווט עליון/תחתון, פעמון (ריק בינתיים), הגדרות: שם
    תצוגה, התראות, קטגוריות, אמצעי התשלום שלי, פריטים לא פעילים, התנתקות, ומסך
    הכניסה הראשונה לאמצעי תשלום.
5.  **תנועות:** פענוח והצגת סכומים, תאריכים, סכמת zod, `visibility` ו-`ownership`,
    Server Actions ליצירה, עריכה, מחיקה והמרה, נעילה אופטימית, היסטוריית שינויים,
    `revision`, והטופס.
6.  **כל התנועות ופרטי תנועה:** לשוניות, פילטרים ב-URL, חיפוש, מיון, cursor, שורה
    ברשימה, מסך פרטים והיסטוריה מתקפלת.
7.  **סקירות וגרפים:** שאילתות הסיכום, בורר החודש, שלושת מסכי הסקירה, רכיב הגרף
    (סעיף 5), ולחיצה על קטגוריה.
8.  **התראות:** יצירה בתוך ה-Transaction של השינוי, הפעמון והמונה, סימון כנקרא לפי
    מזהים, ו"מעבר להוצאה".
9.  **זמן אמת וחיבור:** Pusher ו-endpoint ההרשאה, רענון, `connection-state`, הפס,
    השבתת כתיבה וניסיון חוזר.
10. **PWA:** אפשרויות ללוגו ובחירה, אייקונים, manifest, הוראות התקנה ב-README.
11. **פריסה:** Neon (פרנקפורט, Postgres 16, branch `preview`), Google Cloud
    (Production, "In production"), Pusher (אפליקציה ל-Production), Vercel (`fra1`,
    `vercel-build`, Deployment Checks), ו-`docs/free-tier-limits.md`.
12. **הקשחה וקבלה:** סקירת אבטחה, `npm audit`, `db:backup` ובדיקת שחזור
    (`docs/operations.md`), `docs/acceptance.md`, ובדיקה חיה בשני האייפונים.

## 11. החלטות לאישור

1.  טבלת `member` נפרדת מ-`user` של Better Auth, וכל הטבלאות העסקיות מפנות אליה
    (סעיף 4.2).
2.  Rate limiting של Better Auth עם אחסון במסד הנתונים (סעיף 4.3).
3.  גרפים: `@chakra-ui/charts` עם שלוש התאמות ה-RTL, Tooltip ומקרא משלנו, וטבלה
    חלופית. בטלפון: גלילה או 6 חודשים, ייקבע ב-Phase 7 (סעיף 5.3).
4.  תאריכים: `temporal-polyfill` (סעיף 6).
5.  הגרסאות מסעיף 3, ובדיקה חוזרת בתחילת Phase 1.

## מקורות

-   OurBasket: `OurBasketSpec.md` (יומן ההחלטות), `src/modules/auth/*`,
    `src/lib/auth.ts`, `src/app/(app)/realtime.tsx`, `src/modules/realtime/server.ts`,
    `prisma/migrations/20261111213137_init_list/migration.sql`,
    `docs/free-tier-limits.md`.
-   OurCalendar: `Project Spec.md` (יומן ההחלטות), `docs/discovery.md`,
    `docs/operations.md`, `src/components/connection/connection-state.ts`,
    `src/modules/events/time.ts`, `next.config.ts`, `scripts/backup-db.mjs`.
-   npm registry: גרסאות ותאריכי פרסום, 2026-11-29.
-   Better Auth 1.7.23 (`node_modules` של OurBasket): אפשרויות `rateLimit.storage`
    וברירת המחדל ב-Production.
-   ניסוי הגרף: Recharts 3.10.1 ו-React 19.3.1 בדף `dir="rtl"`, צילום ב-Edge דרך
    Playwright 1.65.
