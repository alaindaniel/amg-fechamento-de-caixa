import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { ControlDatabaseService } from '../database/control-database.service';
import { TenantConnectionManager } from '../database/tenant-connection.manager';
import { TenantProvisionerService } from '../database/tenant-provisioner.service';
import { BackupService } from '../backup/backup.service';
import { BillingService } from '../billing/billing.service';
import { AuthService } from '../auth/auth.service';
import {
  StoreAuditLogEntity,
  StoreSetting,
  StoreUser,
} from '../database/store-entities';
import {
  formatCnpj,
  isValidCnpj,
  normalizeCnpj,
} from '../common/cnpj.util';
import { centsToBrlNumber, parseMoneyToCents } from '../common/money.util';
import type { StoreRegistry } from '../database/control-entities';
import type {
  CreateStoreAdminDto,
  DeleteStoreAdminDto,
  RecordSubscriptionPaymentDto,
  ResetStorePasswordDto,
  UpdateBillingPolicyDto,
  UpdateStoreAdminDto,
} from './admin.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly controlDb: ControlDatabaseService,
    private readonly poolManager: TenantConnectionManager,
    private readonly provisioner: TenantProvisionerService,
    private readonly backupService: BackupService,
    private readonly billingService: BillingService,
    private readonly authService: AuthService,
  ) {}

  private serializeStore(store: StoreRegistry) {
    const subEval = this.poolManager.evaluateSubscriptionState(store);
    // NUNCA retornar dbPasswordEnc nem qualquer senha!
    return {
      id: store.id,
      slug: store.slug,
      companyName: store.companyName,
      tradeName: store.tradeName,
      cnpj: store.cnpj,
      cnpjFormatted: formatCnpj(store.cnpj),
      email: store.email,
      phone: store.phone,
      planName: store.planName,
      monthlyFeeCents: Number(store.monthlyFeeCents),
      monthlyFeeBrl: centsToBrlNumber(store.monthlyFeeCents),
      status: store.status,
      effectiveStatus: subEval.effectiveStatus,
      accessAllowed: subEval.allowed,
      inGracePeriod: subEval.inGracePeriod,
      daysUntilExpiry: subEval.daysUntilExpiry,
      expiresAt: store.expiresAt,
      gracePeriodDays: store.gracePeriodDays,
      dbName: store.dbName,
      dbUser: store.dbUser,
      notes: store.notes,
      lastLoginAt: store.lastLoginAt,
      deletedAt: store.deletedAt,
      finalBackupPath: store.finalBackupPath,
      purgeBackupAfterAt: store.purgeBackupAfterAt,
      createdAt: store.createdAt,
    };
  }

  /**
   * Dashboard do Dono do SaaS — calculado EXCLUSIVAMENTE pelo banco de controle (sem acessar bancos financeiros).
   */
  async getOverview() {
    const allStores = await this.controlDb
      .storesRepo()
      .find({ order: { createdAt: 'DESC' } });

    const liveStores = allStores.filter((s) => s.status !== 'DELETED');
    const deletedStores = allStores.filter((s) => s.status === 'DELETED');

    let activeCount = 0;
    let trialCount = 0;
    let expiredCount = 0;
    let blockedCount = 0;
    let mrrCents = 0;

    for (const s of liveStores) {
      const ev = this.poolManager.evaluateSubscriptionState(s);
      if (ev.effectiveStatus === 'BLOCKED') blockedCount++;
      else if (ev.effectiveStatus === 'EXPIRED') expiredCount++;
      else if (s.status === 'TRIAL') trialCount++;
      else {
        activeCount++;
        mrrCents += Number(s.monthlyFeeCents || 0);
      }
    }

    const recentLogs = await this.controlDb.auditRepo().find({
      order: { createdAt: 'DESC' },
      take: 80,
    });

    const recentPayments = await this.controlDb.paymentsRepo().find({
      order: { createdAt: 'DESC' },
      take: 50,
    });

    const policyRow = await this.controlDb
      .settingsRepo()
      .findOne({ where: { key: 'billing_policy' } });

    return {
      metrics: {
        mrrCents,
        mrrBrl: centsToBrlNumber(mrrCents),
        totalStores: liveStores.length,
        activeStores: activeCount,
        trialStores: trialCount,
        expiredStores: expiredCount,
        blockedStores: blockedCount,
        deletedStores: deletedStores.length,
      },
      poolStats: this.poolManager.getPoolStats(),
      billingGateway: this.billingService.getGatewayStatus(),
      billingPolicy: policyRow?.value || {
        defaultGracePeriodDays: 3,
        expiryWarningDays: 5,
      },
      stores: liveStores.map((s) => this.serializeStore(s)),
      deletedStoresArchive: deletedStores.map((s) => this.serializeStore(s)),
      recentPayments: recentPayments.map((p) => ({
        id: p.id,
        storeId: p.storeId,
        amountCents: Number(p.amountCents),
        amountBrl: centsToBrlNumber(p.amountCents),
        paidAt: p.paidAt,
        referenceMonth: p.referenceMonth,
        newExpiresAt: p.newExpiresAt,
        method: p.method,
        notes: p.notes,
        recordedByAdminEmail: p.recordedByAdminEmail,
      })),
      recentAdminLogs: recentLogs,
    };
  }

  async createStore(
    admin: { id: string; email: string },
    dto: CreateStoreAdminDto,
    ipAddress?: string,
  ) {
    const cnpj = normalizeCnpj(dto.cnpj);
    if (!isValidCnpj(cnpj)) {
      throw new BadRequestException(
        'CNPJ inválido. Verifique os 14 dígitos informados.',
      );
    }

    const email = dto.email.trim().toLowerCase();
    const repo = this.controlDb.storesRepo();

    const dupCnpj = await repo.findOne({ where: { cnpj } });
    if (dupCnpj) {
      throw new BadRequestException(
        'Já existe uma loja cadastrada com este CNPJ.',
      );
    }

    const dupEmail = await repo.findOne({ where: { email } });
    if (dupEmail) {
      throw new BadRequestException(
        'Já existe uma loja cadastrada com este e-mail.',
      );
    }

    const storeId = crypto.randomUUID();
    const baseSlug =
      dto.companyName
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 28) || 'loja';
    const slug = `${baseSlug}-${storeId.slice(0, 6)}`;
    const { dbName, dbUser } = this.provisioner.generateDatabaseNames(baseSlug);

    const policyRow = await this.controlDb
      .settingsRepo()
      .findOne({ where: { key: 'billing_policy' } });
    const defaultGrace = policyRow?.value?.defaultGracePeriodDays ?? 3;

    const defaultExpires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const monthlyFeeCents =
      dto.monthlyFeeInput !== undefined
        ? parseMoneyToCents(dto.monthlyFeeInput)
        : 14990;

    // 1. Provisiona o banco físico isolado e o role exclusivo no PostgreSQL
    const { dbPasswordEnc } =
      await this.provisioner.createIsolatedStoreDatabase({
        storeId,
        dbName,
        dbUser,
        companyName: dto.companyName.trim(),
        ownerEmail: email,
        ownerName: dto.tradeName?.trim() || dto.companyName.trim(),
        ownerPlainPassword: dto.initialPassword,
        initialYear: new Date().getFullYear(),
        initialBalanceCents: 0,
      });

    // 2. Salva cadastro da loja no banco de controle
    const created = await repo.save(
      repo.create({
        id: storeId,
        slug,
        companyName: dto.companyName.trim(),
        tradeName: dto.tradeName?.trim() || null,
        cnpj,
        email,
        phone: dto.phone?.trim() || null,
        planName: dto.planName?.trim() || 'Plano Pro Mensal',
        monthlyFeeCents: String(monthlyFeeCents),
        status: dto.status || 'ACTIVE',
        expiresAt: dto.expiresAt || defaultExpires,
        gracePeriodDays: dto.gracePeriodDays ?? defaultGrace,
        dbName,
        dbUser,
        dbPasswordEnc,
        notes: dto.notes?.trim() || null,
      }),
    );

    await this.controlDb.logAdminAction({
      adminId: admin.id,
      adminEmail: admin.email,
      action: 'CREATE_STORE',
      targetStoreId: created.id,
      targetStoreName: created.companyName,
      details: {
        cnpj: formatCnpj(created.cnpj),
        dbName: created.dbName,
        dbUser: created.dbUser,
        planName: created.planName,
        expiresAt: created.expiresAt,
      },
      ipAddress: ipAddress || null,
    });

    return this.serializeStore(created);
  }

  async updateStore(
    admin: { id: string; email: string },
    storeId: string,
    dto: UpdateStoreAdminDto,
    ipAddress?: string,
  ) {
    const repo = this.controlDb.storesRepo();
    const store = await repo.findOne({ where: { id: storeId } });
    if (!store || store.status === 'DELETED') {
      throw new NotFoundException('Loja não encontrada.');
    }

    if (dto.email && dto.email.trim().toLowerCase() !== store.email) {
      const cleanEmail = dto.email.trim().toLowerCase();
      const dup = await repo.findOne({ where: { email: cleanEmail } });
      if (dup && dup.id !== store.id) {
        throw new BadRequestException('Este e-mail já está em uso por outra loja.');
      }
      store.email = cleanEmail;
    }

    if (dto.companyName !== undefined) {
      store.companyName = dto.companyName.trim();
      // Sincroniza nome de exibição na tabela store_settings da loja
      const { dataSource } = await this.poolManager.getStoreDataSource(
        store.id,
        { bypassSubscriptionBlock: true },
      );
      await dataSource
        .getRepository(StoreSetting)
        .update({ id: 1 }, { companyName: store.companyName });
    }

    if (dto.tradeName !== undefined)
      store.tradeName = dto.tradeName?.trim() || null;
    if (dto.phone !== undefined) store.phone = dto.phone?.trim() || null;
    if (dto.planName !== undefined) store.planName = dto.planName.trim();
    if (dto.monthlyFeeInput !== undefined) {
      store.monthlyFeeCents = String(parseMoneyToCents(dto.monthlyFeeInput));
    }
    if (dto.status !== undefined) store.status = dto.status;
    if (dto.expiresAt !== undefined) store.expiresAt = dto.expiresAt;
    if (dto.gracePeriodDays !== undefined)
      store.gracePeriodDays = dto.gracePeriodDays;
    if (dto.notes !== undefined) store.notes = dto.notes?.trim() || null;

    const saved = await repo.save(store);

    await this.controlDb.logAdminAction({
      adminId: admin.id,
      adminEmail: admin.email,
      action: 'UPDATE_STORE',
      targetStoreId: saved.id,
      targetStoreName: saved.companyName,
      details: {
        status: saved.status,
        expiresAt: saved.expiresAt,
        planName: saved.planName,
        monthlyFeeCents: Number(saved.monthlyFeeCents),
      },
      ipAddress: ipAddress || null,
    });

    return this.serializeStore(saved);
  }

  async resetStorePassword(
    admin: { id: string; email: string },
    storeId: string,
    dto: ResetStorePasswordDto,
    ipAddress?: string,
  ) {
    const { dataSource, store } = await this.poolManager.getStoreDataSource(
      storeId,
      { bypassSubscriptionBlock: true },
    );

    const userRepo = dataSource.getRepository(StoreUser);
    const owner = await userRepo.findOne({
      where: { role: 'OWNER' },
      order: { createdAt: 'ASC' },
    });
    if (!owner) {
      throw new NotFoundException('Usuário proprietário não encontrado na loja.');
    }

    owner.passwordHash = await bcrypt.hash(dto.newPassword, 12);
    owner.failedAttempts = 0;
    owner.lockedUntil = null;
    await userRepo.save(owner);

    await dataSource.getRepository(StoreAuditLogEntity).save(
      dataSource.getRepository(StoreAuditLogEntity).create({
        userIdentifier: admin.email,
        userName: 'Administração do Sistema',
        userRole: 'SUPPORT_ADMIN',
        action: 'UPDATE',
        entity: 'Segurança / Senha',
        details: `Senha do proprietário (${owner.email}) redefinida pelo administrador do sistema.`,
      }),
    );

    await this.controlDb.logAdminAction({
      adminId: admin.id,
      adminEmail: admin.email,
      action: 'RESET_STORE_PASSWORD',
      targetStoreId: store.id,
      targetStoreName: store.companyName,
      details: { targetOwnerEmail: owner.email },
      ipAddress: ipAddress || null,
    });

    return { ok: true, ownerEmail: owner.email };
  }

  async recordSubscriptionPayment(
    admin: { id: string; email: string },
    storeId: string,
    dto: RecordSubscriptionPaymentDto,
    ipAddress?: string,
  ) {
    const repo = this.controlDb.storesRepo();
    const store = await repo.findOne({ where: { id: storeId } });
    if (!store || store.status === 'DELETED') {
      throw new NotFoundException('Loja não encontrada.');
    }

    const amountCents = parseMoneyToCents(dto.amountInput);
    if (amountCents <= 0) {
      throw new BadRequestException('Informe um valor pago maior que zero.');
    }

    const previousExpiresAt = store.expiresAt;
    let newExpiresAt = dto.newExpiresAt;
    if (!newExpiresAt) {
      // Estende +1 mês a partir do vencimento atual (se futuro) ou de hoje (se já vencido)
      const todayIso = new Date().toISOString().slice(0, 10);
      const baseStr =
        store.expiresAt > todayIso ? store.expiresAt : todayIso;
      const d = new Date(`${baseStr}T12:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() + 1);
      newExpiresAt = d.toISOString().slice(0, 10);
    }

    store.expiresAt = newExpiresAt;
    store.status = 'ACTIVE';
    await repo.save(store);

    const payment = await this.controlDb.paymentsRepo().save(
      this.controlDb.paymentsRepo().create({
        storeId: store.id,
        amountCents: String(amountCents),
        paidAt: new Date(),
        referenceMonth: new Date().toISOString().slice(0, 7),
        previousExpiresAt,
        newExpiresAt,
        method: dto.method || 'MANUAL_PIX',
        notes: dto.notes?.trim() || null,
        recordedByAdminEmail: admin.email,
      }),
    );

    await this.controlDb.logAdminAction({
      adminId: admin.id,
      adminEmail: admin.email,
      action: 'RECORD_SUBSCRIPTION_PAYMENT',
      targetStoreId: store.id,
      targetStoreName: store.companyName,
      details: {
        amountCents,
        previousExpiresAt,
        newExpiresAt,
        method: payment.method,
      },
      ipAddress: ipAddress || null,
    });

    return {
      store: this.serializeStore(store),
      paymentId: payment.id,
      newExpiresAt,
    };
  }

  /**
   * Exclusão definitiva da loja com DUPLA CONFIRMAÇÃO:
   * 1. Gera backup final retido por 30 dias em /backups/deleted_stores
   * 2. Apaga por completo o banco PostgreSQL (DROP DATABASE) e o role exclusivo (DROP ROLE)
   * 3. Registra no banco de controle o caminho do backup final e a data de expurgo (+30 dias)
   */
  async deleteStorePermanently(
    admin: { id: string; email: string },
    storeId: string,
    dto: DeleteStoreAdminDto,
    ipAddress?: string,
  ) {
    const repo = this.controlDb.storesRepo();
    const store = await repo.findOne({ where: { id: storeId } });
    if (!store || store.status === 'DELETED') {
      throw new NotFoundException('Loja não encontrada ou já excluída.');
    }

    if (normalizeCnpj(dto.confirmCnpj) !== store.cnpj) {
      throw new BadRequestException(
        'O CNPJ digitado na confirmação não confere com o CNPJ da loja.',
      );
    }

    // 1. Backup final de segurança retido por 30 dias
    const finalBackup = await this.backupService.backupSingleStore(
      store,
      'deleted_stores',
    );

    // 2. Drop completo do banco de dados e do usuário PostgreSQL
    await this.provisioner.dropStoreDatabaseAndRole(
      store.id,
      store.dbName,
      store.dbUser,
    );

    const retentionDays = parseInt(
      process.env.DELETED_STORE_BACKUP_RETENTION_DAYS || '30',
      10,
    );
    const purgeAfter = new Date(
      Date.now() + retentionDays * 24 * 60 * 60 * 1000,
    );

    // Libera CNPJ e e-mail caso precise recadastrar no futuro, preservando histórico de auditoria
    const deletedSuffix = `_del_${Date.now().toString(36)}`;
    const originalCnpj = store.cnpj;
    store.status = 'DELETED';
    store.deletedAt = new Date();
    store.finalBackupPath = finalBackup.filePath;
    store.purgeBackupAfterAt = purgeAfter;
    store.dbPasswordEnc = 'PURGED';
    store.email = `${store.email}${deletedSuffix}`.slice(0, 180);
    store.cnpj = `${store.cnpj.slice(0, 8)}${Math.floor(100000 + Math.random() * 899999)}`;
    await repo.save(store);

    await this.controlDb.logAdminAction({
      adminId: admin.id,
      adminEmail: admin.email,
      action: 'DELETE_STORE_AND_DROP_DB',
      targetStoreId: store.id,
      targetStoreName: store.companyName,
      details: {
        originalCnpj: formatCnpj(originalCnpj),
        droppedDatabase: store.dbName,
        droppedPgRole: store.dbUser,
        finalBackupPath: finalBackup.filePath,
        purgeBackupAfterAt: purgeAfter.toISOString(),
      },
      ipAddress: ipAddress || null,
    });

    return {
      deletedStoreId: store.id,
      droppedDatabase: store.dbName,
      droppedRole: store.dbUser,
      finalBackupPath: finalBackup.filePath,
      retainedUntil: purgeAfter.toISOString(),
    };
  }

  async updateBillingPolicy(
    admin: { id: string; email: string },
    dto: UpdateBillingPolicyDto,
  ) {
    const settingsRepo = this.controlDb.settingsRepo();
    const existing = await settingsRepo.findOne({
      where: { key: 'billing_policy' },
    });
    const nextVal = {
      ...(existing?.value || {}),
      defaultGracePeriodDays: dto.defaultGracePeriodDays,
      expiryWarningDays: dto.expiryWarningDays,
    };
    await settingsRepo.save({ key: 'billing_policy', value: nextVal });

    await this.controlDb.logAdminAction({
      adminId: admin.id,
      adminEmail: admin.email,
      action: 'UPDATE_BILLING_POLICY',
      details: nextVal,
    });
    return nextVal;
  }

  async impersonateStore(
    admin: { id: string; email: string; name: string },
    storeId: string,
    ipAddress?: string,
  ) {
    return this.authService.createImpersonationSession(
      admin,
      storeId,
      ipAddress,
    );
  }
}
