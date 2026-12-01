-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('INCOME', 'EXPENSE');

-- CreateEnum
CREATE TYPE "TransactionScope" AS ENUM ('PERSONAL', 'SHARED');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('CREATE', 'UPDATE', 'DELETE', 'SHARE', 'UNSHARE');

-- CreateTable
CREATE TABLE "member" (
    "key" TEXT NOT NULL,
    "displayName" TEXT,
    "notificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "member_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "category" (
    "id" TEXT NOT NULL,
    "type" "TransactionType" NOT NULL,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_method" (
    "id" TEXT NOT NULL,
    "memberKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "payment_method_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transaction" (
    "id" TEXT NOT NULL,
    "type" "TransactionType" NOT NULL,
    "amountAgorot" INTEGER NOT NULL,
    "transactionDate" DATE NOT NULL,
    "categoryId" TEXT NOT NULL,
    "scope" "TransactionScope" NOT NULL,
    "ownerKey" TEXT,
    "paidByKey" TEXT NOT NULL,
    "paymentMethodId" TEXT NOT NULL,
    "description" TEXT,
    "createdByKey" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "deletedAt" TIMESTAMPTZ(3),
    "deletedByKey" TEXT,

    CONSTRAINT "transaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transaction_audit_event" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "actorKey" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changes" JSONB,
    "snapshot" JSONB,

    CONSTRAINT "transaction_audit_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification" (
    "id" TEXT NOT NULL,
    "recipientKey" TEXT NOT NULL,
    "actorKey" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "snapshot" JSONB NOT NULL,
    "readAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_state" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "revision" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "data_state_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "category_type_sortOrder_idx" ON "category"("type", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "category_type_normalizedName_key" ON "category"("type", "normalizedName");

-- CreateIndex
CREATE UNIQUE INDEX "category_id_type_key" ON "category"("id", "type");

-- CreateIndex
CREATE INDEX "payment_method_memberKey_sortOrder_idx" ON "payment_method"("memberKey", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "payment_method_memberKey_normalizedName_key" ON "payment_method"("memberKey", "normalizedName");

-- CreateIndex
CREATE UNIQUE INDEX "payment_method_id_memberKey_key" ON "payment_method"("id", "memberKey");

-- CreateIndex
CREATE INDEX "transaction_paidByKey_transactionDate_idx" ON "transaction"("paidByKey", "transactionDate");

-- CreateIndex
CREATE INDEX "transaction_scope_transactionDate_idx" ON "transaction"("scope", "transactionDate");

-- CreateIndex
CREATE INDEX "transaction_categoryId_idx" ON "transaction"("categoryId");

-- CreateIndex
CREATE INDEX "transaction_paymentMethodId_idx" ON "transaction"("paymentMethodId");

-- CreateIndex
CREATE INDEX "transaction_audit_event_transactionId_occurredAt_idx" ON "transaction_audit_event"("transactionId", "occurredAt");

-- CreateIndex
CREATE INDEX "notification_recipientKey_readAt_createdAt_idx" ON "notification"("recipientKey", "readAt", "createdAt");

-- CreateIndex
CREATE INDEX "notification_transactionId_idx" ON "notification"("transactionId");

-- AddForeignKey
ALTER TABLE "payment_method" ADD CONSTRAINT "payment_method_memberKey_fkey" FOREIGN KEY ("memberKey") REFERENCES "member"("key") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_categoryId_type_fkey" FOREIGN KEY ("categoryId", "type") REFERENCES "category"("id", "type") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_ownerKey_fkey" FOREIGN KEY ("ownerKey") REFERENCES "member"("key") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_paidByKey_fkey" FOREIGN KEY ("paidByKey") REFERENCES "member"("key") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_paymentMethodId_paidByKey_fkey" FOREIGN KEY ("paymentMethodId", "paidByKey") REFERENCES "payment_method"("id", "memberKey") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_createdByKey_fkey" FOREIGN KEY ("createdByKey") REFERENCES "member"("key") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_deletedByKey_fkey" FOREIGN KEY ("deletedByKey") REFERENCES "member"("key") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transaction_audit_event" ADD CONSTRAINT "transaction_audit_event_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "transaction"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transaction_audit_event" ADD CONSTRAINT "transaction_audit_event_actorKey_fkey" FOREIGN KEY ("actorKey") REFERENCES "member"("key") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_recipientKey_fkey" FOREIGN KEY ("recipientKey") REFERENCES "member"("key") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_actorKey_fkey" FOREIGN KEY ("actorKey") REFERENCES "member"("key") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "transaction"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- ---------------------------------------------------------------------------
-- Rules Prisma can't express in the schema. Prisma doesn't diff CHECK constraints
-- or triggers, so later migrations leave them alone. The server enforces all of these
-- first; here they keep the data right even if a bug or a direct query tries otherwise.
-- ---------------------------------------------------------------------------

-- Members: keys that work in env var names (USER_EMAIL_<KEY>), and a display name that
-- is null (the default) or not blank and at most 20 characters (spec 3.5).
ALTER TABLE "member" ADD CONSTRAINT "member_key_check" CHECK ("key" ~ '^[a-z]+$');
ALTER TABLE "member" ADD CONSTRAINT "member_display_name_check"
  CHECK ("displayName" IS NULL OR (btrim("displayName") <> '' AND char_length("displayName") <= 20));

-- Category and payment method names: not blank, at most 40 characters (spec 6.2, 7.2).
-- The app trims first.
ALTER TABLE "category" ADD CONSTRAINT "category_name_check"
  CHECK (btrim("name") <> '' AND char_length("name") <= 40);
ALTER TABLE "category" ADD CONSTRAINT "category_normalized_name_check"
  CHECK ("normalizedName" <> '');
ALTER TABLE "category" ADD CONSTRAINT "category_version_check" CHECK ("version" >= 1);

ALTER TABLE "payment_method" ADD CONSTRAINT "payment_method_name_check"
  CHECK (btrim("name") <> '' AND char_length("name") <= 40);
ALTER TABLE "payment_method" ADD CONSTRAINT "payment_method_normalized_name_check"
  CHECK ("normalizedName" <> '');
ALTER TABLE "payment_method" ADD CONSTRAINT "payment_method_version_check" CHECK ("version" >= 1);

-- Transactions (spec 4, 21.4).
-- 0.01 ₪ to 1,000,000 ₪, in agorot.
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_amount_check"
  CHECK ("amountAgorot" BETWEEN 1 AND 100000000);
-- Not before 2020. Not in the future is checked by the server, in Israel's time zone.
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_date_check"
  CHECK ("transactionDate" >= DATE '2020-01-01');
-- Null when there is none; otherwise not blank and at most 200 characters.
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_description_check"
  CHECK ("description" IS NULL OR (btrim("description") <> '' AND char_length("description") <= 200));
-- A personal transaction belongs to whoever paid or received it; a shared one has no
-- owner. "IS NOT NULL" matters: a comparison with NULL is NULL, which a CHECK lets pass.
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_owner_check"
  CHECK (
    ("scope" = 'PERSONAL' AND "ownerKey" IS NOT NULL AND "ownerKey" = "paidByKey")
    OR ("scope" = 'SHARED' AND "ownerKey" IS NULL)
  );
-- Deleted means both when and by whom.
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_deleted_check"
  CHECK (("deletedAt" IS NULL) = ("deletedByKey" IS NULL));
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_version_check" CHECK ("version" >= 1);

-- History: an edit records its changes; every other action, the whole transaction.
ALTER TABLE "transaction_audit_event" ADD CONSTRAINT "transaction_audit_event_content_check"
  CHECK (
    ("action" = 'UPDATE' AND "changes" IS NOT NULL)
    OR ("action" <> 'UPDATE' AND "snapshot" IS NOT NULL)
  );

-- Notifications go to the other user, never to whoever made the change (spec 14).
ALTER TABLE "notification" ADD CONSTRAINT "notification_recipient_check"
  CHECK ("recipientKey" <> "actorKey");

-- data_state holds a single row.
ALTER TABLE "data_state" ADD CONSTRAINT "data_state_single_row_check" CHECK ("id" = 1);
ALTER TABLE "data_state" ADD CONSTRAINT "data_state_revision_check" CHECK ("revision" >= 0);

-- Business data is never deleted (spec 21.8): members, transactions (deleting is soft),
-- their history and notifications. The history can't be changed either (spec 21.5).
-- Row triggers don't fire on TRUNCATE, which the tests use to start clean.
CREATE FUNCTION "forbid_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% rows can''t be %d', TG_TABLE_NAME, lower(TG_OP)
    USING ERRCODE = 'check_violation';
END;
$$;

CREATE TRIGGER "member_no_delete" BEFORE DELETE ON "member"
  FOR EACH ROW EXECUTE FUNCTION "forbid_change"();
CREATE TRIGGER "transaction_no_delete" BEFORE DELETE ON "transaction"
  FOR EACH ROW EXECUTE FUNCTION "forbid_change"();
CREATE TRIGGER "notification_no_delete" BEFORE DELETE ON "notification"
  FOR EACH ROW EXECUTE FUNCTION "forbid_change"();
CREATE TRIGGER "transaction_audit_event_no_change" BEFORE UPDATE OR DELETE ON "transaction_audit_event"
  FOR EACH ROW EXECUTE FUNCTION "forbid_change"();
