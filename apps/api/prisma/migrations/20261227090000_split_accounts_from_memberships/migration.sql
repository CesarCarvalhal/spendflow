-- One account per person ("users") and one membership per company ("memberships").
-- The old table already had one row per company, so it becomes "memberships".

ALTER TYPE "UserStatus" RENAME TO "MembershipStatus";

ALTER TABLE "users" RENAME TO "memberships";
ALTER TABLE "memberships" RENAME COLUMN "id" TO "user_id";
ALTER TABLE "memberships" RENAME CONSTRAINT "users_tenant_id_fkey" TO "memberships_tenant_id_fkey";
ALTER INDEX "users_tenant_id_email_key" RENAME TO "memberships_tenant_id_email_key";
ALTER TABLE "memberships" ADD COLUMN "last_access_at" TIMESTAMPTZ(3);

-- The same pair of columns becomes the primary key, so its foreign key is created again.
ALTER TABLE "team_members" DROP CONSTRAINT "team_members_tenant_id_user_id_fkey";
ALTER TABLE "memberships" DROP CONSTRAINT "users_pkey";
DROP INDEX "users_tenant_id_id_key";
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_pkey" PRIMARY KEY ("tenant_id", "user_id");
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_tenant_id_user_id_fkey"
    FOREIGN KEY ("tenant_id", "user_id") REFERENCES "memberships"("tenant_id", "user_id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- People with the same email in several companies end up with a single account.
UPDATE "memberships" SET "email" = lower("email");
INSERT INTO "users" ("id", "email", "created_at", "updated_at")
    SELECT DISTINCT ON ("email") "user_id", "email", "created_at", "updated_at"
    FROM "memberships" ORDER BY "email", "created_at", "user_id";
UPDATE "memberships" m SET "user_id" = u."id"
    FROM "users" u WHERE u."email" = m."email" AND u."id" <> m."user_id";

ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "memberships_user_id_idx" ON "memberships"("user_id");

-- Everything below is not managed by Prisma. See docs/DATABASE.md.

ALTER TABLE "users" ADD CONSTRAINT "users_email_lowercase_check" CHECK ("email" = lower("email"));
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_email_lowercase_check"
    CHECK ("email" = lower("email"));

-- "users" has no RLS: signing in reads it before any company is known.
GRANT SELECT, INSERT ON "users" TO spendflow_app;
GRANT UPDATE ("password_hash", "updated_at") ON "users" TO spendflow_app;

-- The company selector lists the companies of one person. Read only, and only in the
-- transactions of modules/auth that set app.user_id.
CREATE POLICY "own_memberships" ON "memberships" FOR SELECT
    USING ("user_id" = nullif(current_setting('app.user_id', true), '')::uuid);
CREATE POLICY "own_tenants" ON "tenants" FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM "memberships" m
        WHERE m."tenant_id" = "tenants"."id"
          AND m."user_id" = nullif(current_setting('app.user_id', true), '')::uuid
    ));
