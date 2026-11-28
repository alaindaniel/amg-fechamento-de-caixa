import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('admins')
export class AdminUser {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 180, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 180 })
  name: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 255 })
  passwordHash: string;

  @Column({ name: 'must_change_password', type: 'boolean', default: true })
  mustChangePassword: boolean;

  @Column({ name: 'failed_attempts', type: 'int', default: 0 })
  failedAttempts: number;

  @Column({ name: 'locked_until', type: 'timestamptz', nullable: true })
  lockedUntil: Date | null;

  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('admin_refresh_tokens')
export class AdminRefreshToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'admin_id', type: 'uuid' })
  adminId: string;

  @Column({ name: 'token_hash', type: 'varchar', length: 255 })
  tokenHash: string;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

export type StoreSubscriptionStatus =
  | 'ACTIVE'
  | 'TRIAL'
  | 'EXPIRED'
  | 'BLOCKED'
  | 'DELETED';

@Entity('stores')
export class StoreRegistry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 80, unique: true })
  slug: string;

  @Column({ name: 'company_name', type: 'varchar', length: 220 })
  companyName: string;

  @Column({ name: 'trade_name', type: 'varchar', length: 220, nullable: true })
  tradeName: string | null;

  @Column({ type: 'varchar', length: 14, unique: true })
  cnpj: string;

  @Column({ type: 'varchar', length: 180, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 40, nullable: true })
  phone: string | null;

  @Column({ name: 'plan_name', type: 'varchar', length: 100, default: 'Plano Pro Mensal' })
  planName: string;

  @Column({ name: 'monthly_fee_cents', type: 'bigint', default: 14990 })
  monthlyFeeCents: string;

  @Column({ type: 'varchar', length: 30, default: 'ACTIVE' })
  status: StoreSubscriptionStatus;

  @Column({ name: 'expires_at', type: 'date' })
  expiresAt: string;

  @Column({ name: 'grace_period_days', type: 'int', default: 3 })
  gracePeriodDays: number;

  @Column({ name: 'db_name', type: 'varchar', length: 63, unique: true })
  dbName: string;

  @Column({ name: 'db_user', type: 'varchar', length: 63, unique: true })
  dbUser: string;

  @Column({ name: 'db_password_enc', type: 'text' })
  dbPasswordEnc: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date | null;

  @Column({ name: 'final_backup_path', type: 'text', nullable: true })
  finalBackupPath: string | null;

  @Column({ name: 'purge_backup_after_at', type: 'timestamptz', nullable: true })
  purgeBackupAfterAt: Date | null;

  @Column({ name: 'billing_provider', type: 'varchar', length: 30, default: 'MANUAL' })
  billingProvider: string;

  @Column({ name: 'external_customer_id', type: 'varchar', length: 120, nullable: true })
  externalCustomerId: string | null;

  @Column({ name: 'external_subscription_id', type: 'varchar', length: 120, nullable: true })
  externalSubscriptionId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('subscription_payments')
export class SubscriptionPayment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'store_id', type: 'uuid' })
  storeId: string;

  @Column({ name: 'amount_cents', type: 'bigint' })
  amountCents: string;

  @Column({ name: 'paid_at', type: 'timestamptz' })
  paidAt: Date;

  @Column({ name: 'reference_month', type: 'varchar', length: 7 })
  referenceMonth: string;

  @Column({ name: 'previous_expires_at', type: 'date', nullable: true })
  previousExpiresAt: string | null;

  @Column({ name: 'new_expires_at', type: 'date' })
  newExpiresAt: string;

  @Column({ type: 'varchar', length: 40, default: 'MANUAL_PIX' })
  method: string;

  @Column({ name: 'external_id', type: 'varchar', length: 140, nullable: true })
  externalId: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'recorded_by_admin_email', type: 'varchar', length: 180 })
  recordedByAdminEmail: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity('admin_audit_logs')
export class AdminAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'admin_id', type: 'uuid', nullable: true })
  adminId: string | null;

  @Column({ name: 'admin_email', type: 'varchar', length: 180 })
  adminEmail: string;

  @Column({ type: 'varchar', length: 80 })
  action: string;

  @Column({ name: 'target_store_id', type: 'uuid', nullable: true })
  targetStoreId: string | null;

  @Column({ name: 'target_store_name', type: 'varchar', length: 220, nullable: true })
  targetStoreName: string | null;

  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, any> | null;

  @Column({ name: 'ip_address', type: 'varchar', length: 64, nullable: true })
  ipAddress: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity('store_migrations_log')
export class StoreMigrationLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'store_id', type: 'uuid' })
  storeId: string;

  @Column({ name: 'db_name', type: 'varchar', length: 63 })
  dbName: string;

  @Column({ name: 'migration_name', type: 'varchar', length: 180 })
  migrationName: string;

  @Column({ type: 'varchar', length: 20 })
  status: 'SUCCESS' | 'FAILED';

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string | null;

  @CreateDateColumn({ name: 'executed_at', type: 'timestamptz' })
  executedAt: Date;
}

@Entity('system_settings')
export class SystemSetting {
  @Column({ type: 'varchar', length: 80, primary: true })
  key: string;

  @Column({ type: 'jsonb' })
  value: any;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

export const CONTROL_ENTITIES = [
  AdminUser,
  AdminRefreshToken,
  StoreRegistry,
  SubscriptionPayment,
  AdminAuditLog,
  StoreMigrationLog,
  SystemSetting,
];
