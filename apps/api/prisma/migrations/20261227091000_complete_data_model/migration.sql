-- CreateEnum
CREATE TYPE "CredentialTokenPurpose" AS ENUM ('INVITE', 'RESET');

-- CreateEnum
CREATE TYPE "RequestType" AS ENUM ('PURCHASE', 'EXPENSE');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'RETURNED', 'APPROVED', 'REJECTED', 'CANCELLED', 'CLOSED');

-- CreateEnum
CREATE TYPE "StepType" AS ENUM ('TEAM_MANAGER', 'SPECIFIC_USER', 'FINANCE');

-- CreateEnum
CREATE TYPE "StepOrigin" AS ENUM ('RULE', 'BUDGET');

-- CreateEnum
CREATE TYPE "StepStatus" AS ENUM ('WAITING', 'ACTIVE', 'APPROVED', 'RETURNED', 'REJECTED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "BudgetEntryType" AS ENUM ('COMMIT', 'RELEASE', 'CONSUME');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('APPROVAL_REQUESTED', 'REQUEST_RETURNED', 'REQUEST_APPROVED', 'REQUEST_REJECTED', 'REQUEST_COMMENTED', 'BUDGET_THRESHOLD_REACHED');

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "budget_alert_thresholds" INTEGER[] DEFAULT ARRAY[70, 85, 100]::INTEGER[];

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "last_used_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credential_tokens" (
    "id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "purpose" "CredentialTokenPurpose" NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credential_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_permissions" (
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "permission" TEXT NOT NULL,
    "granted_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_permissions_pkey" PRIMARY KEY ("tenant_id","user_id","permission")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "forms" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "request_type" "RequestType" NOT NULL,
    "name" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "forms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "form_categories" (
    "tenant_id" UUID NOT NULL,
    "request_type" "RequestType" NOT NULL,
    "category_id" UUID NOT NULL,
    "form_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "form_categories_pkey" PRIMARY KEY ("tenant_id","request_type","category_id")
);

-- CreateTable
CREATE TABLE "form_versions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "form_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "fields" JSONB NOT NULL,
    "is_current" BOOLEAN NOT NULL,
    "published_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "form_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_rules" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "priority" INTEGER NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "request_type" "RequestType",
    "team_id" UUID,
    "category_id" UUID,
    "above_amount_minor" BIGINT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "approval_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_rule_steps" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "rule_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "type" "StepType" NOT NULL,
    "user_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_rule_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "type" "RequestType" NOT NULL,
    "status" "RequestStatus" NOT NULL DEFAULT 'DRAFT',
    "requester_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "supplier" TEXT,
    "amount_minor" BIGINT,
    "spend_date" DATE,
    "purchase_id" UUID,
    "form_version_id" UUID NOT NULL,
    "custom_values" JSONB NOT NULL DEFAULT '{}',
    "round" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "submitted_at" TIMESTAMPTZ(3),
    "resolved_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_steps" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "round" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "type" "StepType" NOT NULL,
    "assignee_id" UUID,
    "origin" "StepOrigin" NOT NULL DEFAULT 'RULE',
    "status" "StepStatus" NOT NULL DEFAULT 'WAITING',
    "decided_by_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "authorized_overrun_minor" BIGINT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "approval_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "request_comments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "step_id" UUID,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "request_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attachments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "field_key" TEXT,
    "file_name" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budgets" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "budgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budget_entries" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "budget_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "purchase_id" UUID,
    "type" "BudgetEntryType" NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "actor_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "budget_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "request_id" UUID,
    "budget_id" UUID,
    "data" JSONB NOT NULL DEFAULT '{}',
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "from_status" "RequestStatus",
    "to_status" "RequestStatus",
    "comment_id" UUID,
    "data" JSONB NOT NULL DEFAULT '{}',
    "request_id_http" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_tenant_id_user_id_idx" ON "sessions"("tenant_id", "user_id");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "credential_tokens_token_hash_key" ON "credential_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "credential_tokens_tenant_id_user_id_idx" ON "credential_tokens"("tenant_id", "user_id");

-- CreateIndex
CREATE INDEX "credential_tokens_user_id_idx" ON "credential_tokens"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "categories_tenant_id_id_key" ON "categories"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "categories_tenant_id_name_key" ON "categories"("tenant_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "forms_tenant_id_id_key" ON "forms"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "forms_tenant_id_id_request_type_key" ON "forms"("tenant_id", "id", "request_type");

-- CreateIndex
CREATE UNIQUE INDEX "forms_tenant_id_name_key" ON "forms"("tenant_id", "name");

-- CreateIndex
CREATE INDEX "form_categories_tenant_id_form_id_idx" ON "form_categories"("tenant_id", "form_id");

-- CreateIndex
CREATE UNIQUE INDEX "form_versions_tenant_id_id_key" ON "form_versions"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "form_versions_tenant_id_form_id_version_key" ON "form_versions"("tenant_id", "form_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "approval_rules_tenant_id_id_key" ON "approval_rules"("tenant_id", "id");

-- Edited by hand: deferrable, so rules can swap positions inside one transaction
ALTER TABLE "approval_rules" ADD CONSTRAINT "approval_rules_tenant_id_priority_key"
    UNIQUE ("tenant_id", "priority") DEFERRABLE INITIALLY IMMEDIATE;

-- CreateIndex
CREATE UNIQUE INDEX "approval_rule_steps_tenant_id_rule_id_position_key" ON "approval_rule_steps"("tenant_id", "rule_id", "position");

-- CreateIndex
CREATE INDEX "requests_tenant_id_requester_id_created_at_idx" ON "requests"("tenant_id", "requester_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "requests_tenant_id_team_id_status_created_at_idx" ON "requests"("tenant_id", "team_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "requests_tenant_id_status_created_at_idx" ON "requests"("tenant_id", "status", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "requests_tenant_id_id_key" ON "requests"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "requests_tenant_id_number_key" ON "requests"("tenant_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "approval_steps_tenant_id_id_key" ON "approval_steps"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "approval_steps_tenant_id_request_id_round_position_key" ON "approval_steps"("tenant_id", "request_id", "round", "position");

-- CreateIndex
CREATE INDEX "request_comments_tenant_id_request_id_created_at_idx" ON "request_comments"("tenant_id", "request_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "request_comments_tenant_id_id_key" ON "request_comments"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "attachments_storage_key_key" ON "attachments"("storage_key");

-- CreateIndex
CREATE INDEX "attachments_tenant_id_request_id_idx" ON "attachments"("tenant_id", "request_id");

-- CreateIndex
CREATE UNIQUE INDEX "budgets_tenant_id_id_key" ON "budgets"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "budget_entries_tenant_id_budget_id_created_at_idx" ON "budget_entries"("tenant_id", "budget_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "budget_entries_tenant_id_budget_id_type_amount_minor_idx" ON "budget_entries"("tenant_id", "budget_id", "type", "amount_minor");

-- CreateIndex
CREATE INDEX "budget_entries_tenant_id_purchase_id_idx" ON "budget_entries"("tenant_id", "purchase_id");

-- CreateIndex
CREATE UNIQUE INDEX "budget_entries_tenant_id_request_id_type_key" ON "budget_entries"("tenant_id", "request_id", "type");

-- CreateIndex
CREATE INDEX "notifications_tenant_id_user_id_created_at_idx" ON "notifications"("tenant_id", "user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_events_tenant_id_created_at_idx" ON "audit_events"("tenant_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_events_tenant_id_entity_type_entity_id_created_at_idx" ON "audit_events"("tenant_id", "entity_type", "entity_id", "created_at");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_tenant_id_user_id_fkey" FOREIGN KEY ("tenant_id", "user_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credential_tokens" ADD CONSTRAINT "credential_tokens_tenant_id_user_id_fkey" FOREIGN KEY ("tenant_id", "user_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_permissions" ADD CONSTRAINT "user_permissions_tenant_id_user_id_fkey" FOREIGN KEY ("tenant_id", "user_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_permissions" ADD CONSTRAINT "user_permissions_tenant_id_granted_by_id_fkey" FOREIGN KEY ("tenant_id", "granted_by_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "forms" ADD CONSTRAINT "forms_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_categories" ADD CONSTRAINT "form_categories_tenant_id_category_id_fkey" FOREIGN KEY ("tenant_id", "category_id") REFERENCES "categories"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_categories" ADD CONSTRAINT "form_categories_tenant_id_form_id_request_type_fkey" FOREIGN KEY ("tenant_id", "form_id", "request_type") REFERENCES "forms"("tenant_id", "id", "request_type") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_versions" ADD CONSTRAINT "form_versions_tenant_id_form_id_fkey" FOREIGN KEY ("tenant_id", "form_id") REFERENCES "forms"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_versions" ADD CONSTRAINT "form_versions_tenant_id_published_by_id_fkey" FOREIGN KEY ("tenant_id", "published_by_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_rules" ADD CONSTRAINT "approval_rules_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_rules" ADD CONSTRAINT "approval_rules_tenant_id_team_id_fkey" FOREIGN KEY ("tenant_id", "team_id") REFERENCES "teams"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_rules" ADD CONSTRAINT "approval_rules_tenant_id_category_id_fkey" FOREIGN KEY ("tenant_id", "category_id") REFERENCES "categories"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_rule_steps" ADD CONSTRAINT "approval_rule_steps_tenant_id_rule_id_fkey" FOREIGN KEY ("tenant_id", "rule_id") REFERENCES "approval_rules"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_rule_steps" ADD CONSTRAINT "approval_rule_steps_tenant_id_user_id_fkey" FOREIGN KEY ("tenant_id", "user_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_tenant_id_requester_id_fkey" FOREIGN KEY ("tenant_id", "requester_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_tenant_id_team_id_fkey" FOREIGN KEY ("tenant_id", "team_id") REFERENCES "teams"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_tenant_id_category_id_fkey" FOREIGN KEY ("tenant_id", "category_id") REFERENCES "categories"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_tenant_id_form_version_id_fkey" FOREIGN KEY ("tenant_id", "form_version_id") REFERENCES "form_versions"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_tenant_id_purchase_id_fkey" FOREIGN KEY ("tenant_id", "purchase_id") REFERENCES "requests"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_tenant_id_request_id_fkey" FOREIGN KEY ("tenant_id", "request_id") REFERENCES "requests"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_tenant_id_assignee_id_fkey" FOREIGN KEY ("tenant_id", "assignee_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_tenant_id_decided_by_id_fkey" FOREIGN KEY ("tenant_id", "decided_by_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_comments" ADD CONSTRAINT "request_comments_tenant_id_request_id_fkey" FOREIGN KEY ("tenant_id", "request_id") REFERENCES "requests"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_comments" ADD CONSTRAINT "request_comments_tenant_id_author_id_fkey" FOREIGN KEY ("tenant_id", "author_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_comments" ADD CONSTRAINT "request_comments_tenant_id_step_id_fkey" FOREIGN KEY ("tenant_id", "step_id") REFERENCES "approval_steps"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_tenant_id_request_id_fkey" FOREIGN KEY ("tenant_id", "request_id") REFERENCES "requests"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_tenant_id_uploaded_by_id_fkey" FOREIGN KEY ("tenant_id", "uploaded_by_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_tenant_id_team_id_fkey" FOREIGN KEY ("tenant_id", "team_id") REFERENCES "teams"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_entries" ADD CONSTRAINT "budget_entries_tenant_id_budget_id_fkey" FOREIGN KEY ("tenant_id", "budget_id") REFERENCES "budgets"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_entries" ADD CONSTRAINT "budget_entries_tenant_id_request_id_fkey" FOREIGN KEY ("tenant_id", "request_id") REFERENCES "requests"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_entries" ADD CONSTRAINT "budget_entries_tenant_id_purchase_id_fkey" FOREIGN KEY ("tenant_id", "purchase_id") REFERENCES "requests"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_entries" ADD CONSTRAINT "budget_entries_tenant_id_actor_id_fkey" FOREIGN KEY ("tenant_id", "actor_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_tenant_id_user_id_fkey" FOREIGN KEY ("tenant_id", "user_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_tenant_id_request_id_fkey" FOREIGN KEY ("tenant_id", "request_id") REFERENCES "requests"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_tenant_id_budget_id_fkey" FOREIGN KEY ("tenant_id", "budget_id") REFERENCES "budgets"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_tenant_id_actor_id_fkey" FOREIGN KEY ("tenant_id", "actor_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_tenant_id_comment_id_fkey" FOREIGN KEY ("tenant_id", "comment_id") REFERENCES "request_comments"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Everything below is not managed by Prisma. See docs/DATABASE.md.

-- Checks
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_budget_alert_thresholds_check"
    CHECK (cardinality("budget_alert_thresholds") BETWEEN 1 AND 5
        AND 1 <= ALL ("budget_alert_thresholds") AND 100 >= ALL ("budget_alert_thresholds"));
ALTER TABLE "user_permissions" ADD CONSTRAINT "user_permissions_permission_check"
    CHECK ("permission" IN ('finance.review', 'budgets.manage'));
ALTER TABLE "forms" ADD CONSTRAINT "forms_default_is_active_check"
    CHECK ("is_active" OR NOT "is_default");
ALTER TABLE "approval_rules" ADD CONSTRAINT "approval_rules_default_check"
    CHECK (NOT "is_default" OR ("is_active"
        AND num_nonnulls("request_type", "team_id", "category_id", "above_amount_minor") = 0));
ALTER TABLE "approval_rules" ADD CONSTRAINT "approval_rules_amount_check"
    CHECK ("above_amount_minor" BETWEEN 0 AND 10000000000000);
ALTER TABLE "approval_rule_steps" ADD CONSTRAINT "approval_rule_steps_user_check"
    CHECK (("type" = 'SPECIFIC_USER') = ("user_id" IS NOT NULL));
ALTER TABLE "requests" ADD CONSTRAINT "requests_purchase_check"
    CHECK ("purchase_id" IS NULL OR "type" = 'EXPENSE');
ALTER TABLE "requests" ADD CONSTRAINT "requests_closed_check"
    CHECK ("status" <> 'CLOSED' OR "type" = 'PURCHASE');
ALTER TABLE "requests" ADD CONSTRAINT "requests_complete_check"
    CHECK ("status" IN ('DRAFT', 'RETURNED', 'CANCELLED')
        OR ("amount_minor" IS NOT NULL AND "spend_date" IS NOT NULL));
ALTER TABLE "requests" ADD CONSTRAINT "requests_amount_check"
    CHECK ("amount_minor" BETWEEN 1 AND 10000000000000);
ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_assignee_check"
    CHECK (("type" = 'SPECIFIC_USER') = ("assignee_id" IS NOT NULL));
ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_decision_check"
    CHECK (("status" IN ('APPROVED', 'RETURNED', 'REJECTED')) = ("decided_by_id" IS NOT NULL)
        AND ("decided_by_id" IS NULL) = ("decided_at" IS NULL));
ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_overrun_check"
    CHECK ("authorized_overrun_minor" IS NULL
        OR ("authorized_overrun_minor" > 0 AND "type" = 'FINANCE' AND "status" = 'APPROVED'));
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_size_check" CHECK ("size_bytes" > 0);
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_period_check" CHECK ("ends_on" >= "starts_on");
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_amount_check"
    CHECK ("amount_minor" BETWEEN 0 AND 10000000000000);
ALTER TABLE "budget_entries" ADD CONSTRAINT "budget_entries_amount_check"
    CHECK ("amount_minor" > 0);
ALTER TABLE "budget_entries" ADD CONSTRAINT "budget_entries_purchase_check"
    CHECK (("type" IN ('COMMIT', 'RELEASE')) = ("purchase_id" IS NOT NULL));
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_subject_check"
    CHECK (num_nonnulls("request_id", "budget_id") = 1);
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_transition_check"
    CHECK ("from_status" IS NULL OR "to_status" IS NOT NULL);

-- Two budgets of one team can never cover the same day.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_no_overlap" EXCLUDE USING gist (
    "tenant_id" WITH =, "team_id" WITH =, daterange("starts_on", "ends_on", '[]') WITH &&);

-- Partial indexes
CREATE UNIQUE INDEX "forms_one_default_idx" ON "forms"("tenant_id", "request_type")
    WHERE "is_default";
CREATE UNIQUE INDEX "form_versions_one_current_idx" ON "form_versions"("tenant_id", "form_id")
    WHERE "is_current";
CREATE UNIQUE INDEX "approval_rules_one_default_idx" ON "approval_rules"("tenant_id")
    WHERE "is_default";
CREATE UNIQUE INDEX "approval_steps_one_active_idx" ON "approval_steps"("tenant_id", "request_id")
    WHERE "status" = 'ACTIVE';
CREATE UNIQUE INDEX "approval_steps_one_decision_each_idx"
    ON "approval_steps"("tenant_id", "request_id", "round", "decided_by_id")
    WHERE "decided_by_id" IS NOT NULL AND "origin" = 'RULE';
CREATE INDEX "approval_steps_inbox_idx" ON "approval_steps"("tenant_id", "type", "assignee_id")
    WHERE "status" = 'ACTIVE';
CREATE INDEX "requests_purchase_idx" ON "requests"("tenant_id", "purchase_id")
    WHERE "purchase_id" IS NOT NULL;
CREATE INDEX "notifications_unread_idx" ON "notifications"("tenant_id", "user_id")
    WHERE "read_at" IS NULL;

-- Privileges. History, budget entries and comments can be added but never changed or deleted.
GRANT SELECT, INSERT, UPDATE, DELETE ON "sessions", "credential_tokens" TO spendflow_app;
GRANT UPDATE ("budget_alert_thresholds") ON "tenants" TO spendflow_app;
GRANT UPDATE ("is_current") ON "form_versions" TO spendflow_app;
GRANT UPDATE ("read_at") ON "notifications" TO spendflow_app;
GRANT SELECT, INSERT, DELETE ON "user_permissions" TO spendflow_app;
GRANT SELECT, INSERT, UPDATE ON "categories" TO spendflow_app;
GRANT SELECT, INSERT, UPDATE ON "forms" TO spendflow_app;
GRANT SELECT, INSERT, DELETE ON "form_categories" TO spendflow_app;
GRANT SELECT, INSERT ON "form_versions" TO spendflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "approval_rules" TO spendflow_app;
GRANT SELECT, INSERT, DELETE ON "approval_rule_steps" TO spendflow_app;
GRANT SELECT, INSERT, UPDATE ON "requests" TO spendflow_app;
GRANT SELECT, INSERT, UPDATE ON "approval_steps" TO spendflow_app;
GRANT SELECT, INSERT ON "request_comments" TO spendflow_app;
GRANT SELECT, INSERT, DELETE ON "attachments" TO spendflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "budgets" TO spendflow_app;
GRANT SELECT, INSERT ON "budget_entries" TO spendflow_app;
GRANT SELECT, INSERT ON "notifications" TO spendflow_app;
GRANT SELECT, INSERT ON "audit_events" TO spendflow_app;

-- Row level security
ALTER TABLE "user_permissions" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "user_permissions"
    USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "categories"
    USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "forms" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "forms"
    USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "form_categories" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "form_categories"
    USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "form_versions" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "form_versions"
    USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "approval_rules" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "approval_rules"
    USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "approval_rule_steps" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "approval_rule_steps"
    USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "requests" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "requests"
    USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "approval_steps" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "approval_steps"
    USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "request_comments" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "request_comments"
    USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "attachments" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "attachments"
    USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "budgets" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "budgets"
    USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "budget_entries" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "budget_entries"
    USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "notifications"
    USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "audit_events" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "audit_events"
    USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
