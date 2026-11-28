import {
  Entity,
  PrimaryGeneratedColumn,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('store_settings')
export class StoreSetting {
  @PrimaryColumn({ type: 'int', default: 1 })
  id: number;

  @Column({ name: 'company_name', type: 'varchar', length: 220 })
  companyName: string;

  @Column({ name: 'active_year', type: 'int', default: 2026 })
  activeYear: number;

  @Column({ name: 'initial_balance_cents', type: 'bigint', default: 0 })
  initialBalanceCents: string;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('fiscal_years')
export class FiscalYear {
  @PrimaryColumn({ type: 'int' })
  year: number;

  @Column({ name: 'initial_balance_cents', type: 'bigint', default: 0 })
  initialBalanceCents: string;

  @Column({ name: 'carry_over_previous_year', type: 'boolean', default: false })
  carryOverPreviousYear: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

export type StoreUserRole = 'OWNER' | 'OPERATOR';

@Entity('users')
export class StoreUser {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 180, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 180 })
  name: string;

  @Column({ type: 'varchar', length: 20, default: 'OWNER' })
  role: StoreUserRole;

  @Column({ name: 'password_hash', type: 'varchar', length: 255 })
  passwordHash: string;

  @Column({ name: 'must_change_password', type: 'boolean', default: false })
  mustChangePassword: boolean;

  @Column({ type: 'boolean', default: true })
  active: boolean;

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

@Entity('refresh_tokens')
export class StoreRefreshToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'token_hash', type: 'varchar', length: 255 })
  tokenHash: string;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

export type PaymentMethodCategory = 'CASH' | 'CARD' | 'VOUCHER' | 'PIX' | 'OTHER';

@Entity('payment_methods')
export class PaymentMethodEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 120, unique: true })
  name: string;

  @Column({ type: 'varchar', length: 20, default: 'CARD' })
  type: PaymentMethodCategory;

  @Column({ name: 'sort_order', type: 'int', default: 100 })
  sortOrder: number;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity('daily_closings')
export class DailyClosingEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'date', unique: true })
  date: string;

  @Column({ type: 'int' })
  year: number;

  @Column({ type: 'int' })
  month: number;

  @Column({ type: 'int' })
  day: number;

  @Column({ name: 'initial_balance_override_cents', type: 'bigint', nullable: true })
  initialBalanceOverrideCents: string | null;

  @Column({ name: 'cash_entry_cents', type: 'bigint', default: 0 })
  cashEntryCents: string;

  @Column({ name: 'reduction_z_cents', type: 'bigint', default: 0 })
  reductionZCents: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ name: 'updated_by_name', type: 'varchar', length: 180, nullable: true })
  updatedByName: string | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('daily_closing_payments')
export class DailyClosingPaymentEntity {
  @PrimaryColumn({ name: 'daily_closing_id', type: 'uuid' })
  dailyClosingId: string;

  @PrimaryColumn({ name: 'payment_method_id', type: 'uuid' })
  paymentMethodId: string;

  @Column({ name: 'amount_cents', type: 'bigint', default: 0 })
  amountCents: string;
}

@Entity('expenses')
export class ExpenseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'int' })
  year: number;

  @Column({ type: 'int' })
  month: number;

  @Column({ type: 'int' })
  day: number;

  @Column({ type: 'varchar', length: 280 })
  supplier: string;

  @Column({ name: 'invoice_number', type: 'varchar', length: 80, default: '' })
  invoiceNumber: string;

  @Column({ name: 'invoice_date', type: 'varchar', length: 40, default: '' })
  invoiceDate: string;

  @Column({ type: 'varchar', length: 10 })
  category: 'CMV' | 'DIV';

  @Column({ name: 'amount_cents', type: 'bigint' })
  amountCents: string;

  @Column({ name: 'created_by_name', type: 'varchar', length: 180, nullable: true })
  createdByName: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('audit_logs')
export class StoreAuditLogEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'user_identifier', type: 'varchar', length: 180 })
  userIdentifier: string;

  @Column({ name: 'user_name', type: 'varchar', length: 180 })
  userName: string;

  @Column({ name: 'user_role', type: 'varchar', length: 40, default: 'OWNER' })
  userRole: string;

  @Column({ type: 'varchar', length: 40 })
  action: string;

  @Column({ type: 'varchar', length: 80 })
  entity: string;

  @Column({ name: 'entity_id', type: 'varchar', length: 80, nullable: true })
  entityId: string | null;

  @Column({ type: 'text' })
  details: string;

  @Column({ type: 'text', nullable: true })
  justification: string | null;

  @Column({ name: 'previous_value', type: 'text', nullable: true })
  previousValue: string | null;

  @Column({ name: 'new_value', type: 'text', nullable: true })
  newValue: string | null;
}

export const STORE_ENTITIES = [
  StoreSetting,
  FiscalYear,
  StoreUser,
  StoreRefreshToken,
  PaymentMethodEntity,
  DailyClosingEntity,
  DailyClosingPaymentEntity,
  ExpenseEntity,
  StoreAuditLogEntity,
];
