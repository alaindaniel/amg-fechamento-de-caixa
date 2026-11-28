import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitStoreSchema1700000001000 implements MigrationInterface {
  name = 'InitStoreSchema1700000001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "store_settings" (
        "id" int PRIMARY KEY DEFAULT 1,
        "company_name" varchar(220) NOT NULL,
        "active_year" int NOT NULL DEFAULT 2026,
        "initial_balance_cents" bigint NOT NULL DEFAULT 0,
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "fiscal_years" (
        "year" int PRIMARY KEY,
        "initial_balance_cents" bigint NOT NULL DEFAULT 0,
        "carry_over_previous_year" boolean NOT NULL DEFAULT false,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "users" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "email" varchar(180) NOT NULL UNIQUE,
        "name" varchar(180) NOT NULL,
        "role" varchar(20) NOT NULL DEFAULT 'OWNER',
        "password_hash" varchar(255) NOT NULL,
        "must_change_password" boolean NOT NULL DEFAULT false,
        "active" boolean NOT NULL DEFAULT true,
        "failed_attempts" int NOT NULL DEFAULT 0,
        "locked_until" timestamptz NULL,
        "last_login_at" timestamptz NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "refresh_tokens" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "token_hash" varchar(255) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "revoked_at" timestamptz NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "payment_methods" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name" varchar(120) NOT NULL UNIQUE,
        "type" varchar(20) NOT NULL DEFAULT 'CARD',
        "sort_order" int NOT NULL DEFAULT 100,
        "active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "daily_closings" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "date" date NOT NULL UNIQUE,
        "year" int NOT NULL,
        "month" int NOT NULL,
        "day" int NOT NULL,
        "initial_balance_override_cents" bigint NULL,
        "cash_entry_cents" bigint NOT NULL DEFAULT 0,
        "reduction_z_cents" bigint NOT NULL DEFAULT 0,
        "notes" text NOT NULL DEFAULT '',
        "updated_by_name" varchar(180) NULL,
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "daily_closing_payments" (
        "daily_closing_id" uuid NOT NULL REFERENCES "daily_closings"("id") ON DELETE CASCADE,
        "payment_method_id" uuid NOT NULL REFERENCES "payment_methods"("id") ON DELETE RESTRICT,
        "amount_cents" bigint NOT NULL DEFAULT 0,
        PRIMARY KEY ("daily_closing_id", "payment_method_id")
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "expenses" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "date" date NOT NULL,
        "year" int NOT NULL,
        "month" int NOT NULL,
        "day" int NOT NULL,
        "supplier" varchar(280) NOT NULL,
        "invoice_number" varchar(80) NOT NULL DEFAULT '',
        "invoice_date" varchar(40) NOT NULL DEFAULT '',
        "category" varchar(10) NOT NULL CHECK ("category" IN ('CMV', 'DIV')),
        "amount_cents" bigint NOT NULL CHECK ("amount_cents" > 0),
        "created_by_name" varchar(180) NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "audit_logs" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "user_identifier" varchar(180) NOT NULL,
        "user_name" varchar(180) NOT NULL,
        "user_role" varchar(40) NOT NULL DEFAULT 'OWNER',
        "action" varchar(40) NOT NULL,
        "entity" varchar(80) NOT NULL,
        "entity_id" varchar(80) NULL,
        "details" text NOT NULL,
        "justification" text NULL,
        "previous_value" text NULL,
        "new_value" text NULL
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "audit_logs";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "expenses";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "daily_closing_payments";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "daily_closings";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "payment_methods";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "refresh_tokens";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "fiscal_years";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "store_settings";`);
  }
}

export class AddStorePerformanceIndexes1700000002000
  implements MigrationInterface
{
  name = 'AddStorePerformanceIndexes1700000002000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_daily_closings_year_month"
      ON "daily_closings" ("year", "month", "day");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_expenses_year_month"
      ON "expenses" ("year", "month", "day");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_store_audit_created"
      ON "audit_logs" ("created_at" DESC);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_store_audit_created";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_expenses_year_month";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_daily_closings_year_month";`);
  }
}

export const STORE_MIGRATIONS = [
  InitStoreSchema1700000001000,
  AddStorePerformanceIndexes1700000002000,
];
