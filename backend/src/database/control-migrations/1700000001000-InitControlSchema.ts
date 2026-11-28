import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitControlSchema1700000001000 implements MigrationInterface {
  name = 'InitControlSchema1700000001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto";`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "admins" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "email" varchar(180) NOT NULL UNIQUE,
        "name" varchar(180) NOT NULL,
        "password_hash" varchar(255) NOT NULL,
        "must_change_password" boolean NOT NULL DEFAULT true,
        "failed_attempts" int NOT NULL DEFAULT 0,
        "locked_until" timestamptz NULL,
        "last_login_at" timestamptz NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "admin_refresh_tokens" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "admin_id" uuid NOT NULL REFERENCES "admins"("id") ON DELETE CASCADE,
        "token_hash" varchar(255) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "revoked_at" timestamptz NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "stores" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "slug" varchar(80) NOT NULL UNIQUE,
        "company_name" varchar(220) NOT NULL,
        "trade_name" varchar(220) NULL,
        "cnpj" varchar(14) NOT NULL UNIQUE,
        "email" varchar(180) NOT NULL UNIQUE,
        "phone" varchar(40) NULL,
        "plan_name" varchar(100) NOT NULL DEFAULT 'Plano Pro Mensal',
        "monthly_fee_cents" bigint NOT NULL DEFAULT 14990,
        "status" varchar(30) NOT NULL DEFAULT 'ACTIVE',
        "expires_at" date NOT NULL,
        "grace_period_days" int NOT NULL DEFAULT 3,
        "db_name" varchar(63) NOT NULL UNIQUE,
        "db_user" varchar(63) NOT NULL UNIQUE,
        "db_password_enc" text NOT NULL,
        "notes" text NULL,
        "last_login_at" timestamptz NULL,
        "deleted_at" timestamptz NULL,
        "final_backup_path" text NULL,
        "purge_backup_after_at" timestamptz NULL,
        "billing_provider" varchar(30) NOT NULL DEFAULT 'MANUAL',
        "external_customer_id" varchar(120) NULL,
        "external_subscription_id" varchar(120) NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_stores_status" ON "stores" ("status");
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "subscription_payments" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "store_id" uuid NOT NULL REFERENCES "stores"("id") ON DELETE CASCADE,
        "amount_cents" bigint NOT NULL,
        "paid_at" timestamptz NOT NULL DEFAULT now(),
        "reference_month" varchar(7) NOT NULL,
        "previous_expires_at" date NULL,
        "new_expires_at" date NOT NULL,
        "method" varchar(40) NOT NULL DEFAULT 'MANUAL_PIX',
        "external_id" varchar(140) NULL,
        "notes" text NULL,
        "recorded_by_admin_email" varchar(180) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "admin_audit_logs" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "admin_id" uuid NULL,
        "admin_email" varchar(180) NOT NULL,
        "action" varchar(80) NOT NULL,
        "target_store_id" uuid NULL,
        "target_store_name" varchar(220) NULL,
        "details" jsonb NULL,
        "ip_address" varchar(64) NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_admin_audit_created" ON "admin_audit_logs" ("created_at" DESC);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "store_migrations_log" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "store_id" uuid NOT NULL,
        "db_name" varchar(63) NOT NULL,
        "migration_name" varchar(180) NOT NULL,
        "status" varchar(20) NOT NULL,
        "error_message" text NULL,
        "executed_at" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "system_settings" (
        "key" varchar(80) PRIMARY KEY,
        "value" jsonb NOT NULL,
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "system_settings";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "store_migrations_log";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "admin_audit_logs";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "subscription_payments";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "stores";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "admin_refresh_tokens";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "admins";`);
  }
}

export const CONTROL_MIGRATIONS = [InitControlSchema1700000001000];
