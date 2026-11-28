import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { ControlDatabaseService } from '../database/control-database.service';
import { TenantConnectionManager } from '../database/tenant-connection.manager';
import {
  StoreAuditLogEntity,
  StoreRefreshToken,
  StoreUser,
} from '../database/store-entities';
import { normalizeCnpj } from '../common/cnpj.util';
import type {
  AdminLoginDto,
  ChangePasswordDto,
  StoreLoginDto,
} from './auth.dto';
import type { AdminJwtPayload, StoreJwtPayload } from './auth.guards';
import type { StoreRegistry } from '../database/control-entities';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

@Injectable()
export class AuthService {
  constructor(
    private readonly controlDb: ControlDatabaseService,
    private readonly poolManager: TenantConnectionManager,
    private readonly jwt: JwtService,
  ) {}

  private hashRefreshToken(raw: string): string {
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  private getRefreshExpiryDate(): Date {
    return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  }

  // =========================================================================
  // AUTENTICAÇÃO DO ADMINISTRADOR MASTER (BANCO DE CONTROLE)
  // =========================================================================
  async adminLogin(dto: AdminLoginDto, ipAddress?: string) {
    const email = dto.email.trim().toLowerCase();
    const repo = this.controlDb.adminsRepo();
    const admin = await repo.findOne({ where: { email } });

    if (!admin) {
      throw new UnauthorizedException('E-mail ou senha incorretos.');
    }

    if (admin.lockedUntil && admin.lockedUntil.getTime() > Date.now()) {
      const mins = Math.ceil(
        (admin.lockedUntil.getTime() - Date.now()) / 60000,
      );
      throw new ForbiddenException(
        `Muitas tentativas incorretas. Aguarde ${mins} minuto(s) e tente novamente.`,
      );
    }

    const valid = await bcrypt.compare(dto.password, admin.passwordHash);
    if (!valid) {
      admin.failedAttempts += 1;
      if (admin.failedAttempts >= MAX_FAILED_ATTEMPTS) {
        admin.lockedUntil = new Date(
          Date.now() + LOCKOUT_MINUTES * 60 * 1000,
        );
      }
      await repo.save(admin);
      throw new UnauthorizedException('E-mail ou senha incorretos.');
    }

    admin.failedAttempts = 0;
    admin.lockedUntil = null;
    admin.lastLoginAt = new Date();
    await repo.save(admin);

    await this.controlDb.logAdminAction({
      adminId: admin.id,
      adminEmail: admin.email,
      action: 'ADMIN_LOGIN',
      ipAddress: ipAddress || null,
    });

    const tokens = await this.issueAdminTokens(admin.id, admin.email, admin.name, admin.mustChangePassword);
    return {
      ...tokens,
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        mustChangePassword: admin.mustChangePassword,
      },
    };
  }

  private async issueAdminTokens(
    adminId: string,
    email: string,
    name: string,
    mustChangePassword: boolean,
  ) {
    const payload: AdminJwtPayload = {
      sub: adminId,
      email,
      name,
      scope: 'ADMIN',
      mustChangePassword,
    };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: process.env.JWT_ACCESS_SECRET,
      expiresIn: (process.env.JWT_ACCESS_EXPIRES_IN || '15m') as any,
    });

    const rawRefresh = `${adminId}.${crypto.randomBytes(32).toString('hex')}`;
    const rtRepo = this.controlDb.adminRefreshTokensRepo();
    await rtRepo.save(
      rtRepo.create({
        adminId,
        tokenHash: this.hashRefreshToken(rawRefresh),
        expiresAt: this.getRefreshExpiryDate(),
      }),
    );

    return { accessToken, refreshToken: rawRefresh };
  }

  async adminRefresh(rawRefreshToken: string) {
    const [adminId] = (rawRefreshToken || '').split('.');
    if (!adminId) {
      throw new UnauthorizedException('Sessão expirada.');
    }
    const tokenHash = this.hashRefreshToken(rawRefreshToken);
    const rtRepo = this.controlDb.adminRefreshTokensRepo();
    const record = await rtRepo.findOne({
      where: { adminId, tokenHash },
    });

    if (
      !record ||
      record.revokedAt ||
      record.expiresAt.getTime() <= Date.now()
    ) {
      throw new UnauthorizedException('Sessão expirada. Faça login novamente.');
    }

    record.revokedAt = new Date();
    await rtRepo.save(record);

    const admin = await this.controlDb
      .adminsRepo()
      .findOne({ where: { id: adminId } });
    if (!admin) {
      throw new UnauthorizedException('Administrador não encontrado.');
    }

    const tokens = await this.issueAdminTokens(
      admin.id,
      admin.email,
      admin.name,
      admin.mustChangePassword,
    );
    return {
      ...tokens,
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        mustChangePassword: admin.mustChangePassword,
      },
    };
  }

  async adminChangePassword(adminId: string, dto: ChangePasswordDto) {
    const repo = this.controlDb.adminsRepo();
    const admin = await repo.findOne({ where: { id: adminId } });
    if (!admin) {
      throw new UnauthorizedException('Administrador não encontrado.');
    }

    const valid = await bcrypt.compare(dto.currentPassword, admin.passwordHash);
    if (!valid) {
      throw new BadRequestException('A senha atual informada está incorreta.');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'A nova senha deve ser diferente da senha atual.',
      );
    }

    admin.passwordHash = await bcrypt.hash(dto.newPassword, 12);
    admin.mustChangePassword = false;
    await repo.save(admin);

    await this.controlDb.logAdminAction({
      adminId: admin.id,
      adminEmail: admin.email,
      action: 'ADMIN_PASSWORD_CHANGED',
    });

    const tokens = await this.issueAdminTokens(
      admin.id,
      admin.email,
      admin.name,
      false,
    );
    return {
      ...tokens,
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        mustChangePassword: false,
      },
    };
  }

  // =========================================================================
  // AUTENTICAÇÃO DAS LOJAS (CONSULTA BANCO CONTROLE -> VALIDA SENHA NO BANCO DA LOJA)
  // =========================================================================
  private async findStoreInControlDb(identifier: string): Promise<StoreRegistry | null> {
    const clean = identifier.trim().toLowerCase();
    const digits = normalizeCnpj(identifier);
    const repo = this.controlDb.storesRepo();

    if (digits.length === 14) {
      const byCnpj = await repo.findOne({ where: { cnpj: digits } });
      if (byCnpj && byCnpj.status !== 'DELETED') return byCnpj;
    }

    const byEmail = await repo.findOne({ where: { email: clean } });
    if (byEmail && byEmail.status !== 'DELETED') return byEmail;

    return null;
  }

  async storeLogin(dto: StoreLoginDto) {
    const store = await this.findStoreInControlDb(dto.identifier);
    if (!store) {
      throw new UnauthorizedException(
        'Loja não encontrada. Confira o CNPJ ou o e-mail informado.',
      );
    }

    // Verifica bloqueio por vencimento ou bloqueio administrativo ANTES de autenticar
    this.poolManager.assertStoreAccessAllowed(store);

    const { dataSource } = await this.poolManager.getStoreDataSource(store.id);
    const userRepo = dataSource.getRepository(StoreUser);

    let targetUser: StoreUser | null = null;
    if (dto.operatorEmail?.trim()) {
      targetUser = await userRepo.findOne({
        where: { email: dto.operatorEmail.trim().toLowerCase() },
      });
    } else if (dto.identifier.includes('@')) {
      targetUser = await userRepo.findOne({
        where: { email: dto.identifier.trim().toLowerCase() },
      });
    }

    if (!targetUser) {
      targetUser = await userRepo.findOne({
        where: { role: 'OWNER', active: true },
        order: { createdAt: 'ASC' },
      });
    }

    if (!targetUser || !targetUser.active) {
      throw new UnauthorizedException('Usuário ou senha incorretos.');
    }

    if (
      targetUser.lockedUntil &&
      targetUser.lockedUntil.getTime() > Date.now()
    ) {
      const mins = Math.ceil(
        (targetUser.lockedUntil.getTime() - Date.now()) / 60000,
      );
      throw new ForbiddenException(
        `Acesso temporariamente bloqueado por tentativas incorretas. Tente novamente em ${mins} minuto(s).`,
      );
    }

    const valid = await bcrypt.compare(dto.password, targetUser.passwordHash);
    if (!valid) {
      targetUser.failedAttempts += 1;
      if (targetUser.failedAttempts >= MAX_FAILED_ATTEMPTS) {
        targetUser.lockedUntil = new Date(
          Date.now() + LOCKOUT_MINUTES * 60 * 1000,
        );
      }
      await userRepo.save(targetUser);
      throw new UnauthorizedException('CNPJ/E-mail ou senha incorretos.');
    }

    targetUser.failedAttempts = 0;
    targetUser.lockedUntil = null;
    targetUser.lastLoginAt = new Date();
    await userRepo.save(targetUser);

    store.lastLoginAt = new Date();
    await this.controlDb.storesRepo().save(store);

    const tokens = await this.issueStoreTokens(store, targetUser);
    const subState = this.poolManager.evaluateSubscriptionState(store);

    return {
      ...tokens,
      user: {
        id: targetUser.id,
        email: targetUser.email,
        name: targetUser.name,
        role: targetUser.role,
        mustChangePassword: targetUser.mustChangePassword,
      },
      store: {
        companyName: store.companyName,
        cnpj: store.cnpj,
        planName: store.planName,
        status: store.status,
        expiresAt: store.expiresAt,
        daysUntilExpiry: subState.daysUntilExpiry,
        inGracePeriod: subState.inGracePeriod,
      },
    };
  }

  private async issueStoreTokens(
    store: StoreRegistry,
    user: StoreUser,
    impersonatedByAdminEmail?: string,
  ) {
    const payload: StoreJwtPayload = {
      sub: user.id,
      storeId: store.id,
      email: user.email,
      name: user.name,
      role: user.role,
      scope: 'STORE',
      ...(impersonatedByAdminEmail ? { impersonatedByAdminEmail } : {}),
    };

    const accessToken = await this.jwt.signAsync(payload, {
      secret: process.env.JWT_ACCESS_SECRET,
      expiresIn: (process.env.JWT_ACCESS_EXPIRES_IN || '15m') as any,
    });

    if (impersonatedByAdminEmail) {
      return { accessToken, refreshToken: null };
    }

    const { dataSource } = await this.poolManager.getStoreDataSource(store.id, {
      bypassSubscriptionBlock: true,
    });
    const rawRefresh = `${store.id}.${user.id}.${crypto.randomBytes(32).toString('hex')}`;
    const rtRepo = dataSource.getRepository(StoreRefreshToken);
    await rtRepo.save(
      rtRepo.create({
        userId: user.id,
        tokenHash: this.hashRefreshToken(rawRefresh),
        expiresAt: this.getRefreshExpiryDate(),
      }),
    );

    return { accessToken, refreshToken: rawRefresh };
  }

  async storeRefresh(rawRefreshToken: string) {
    const parts = (rawRefreshToken || '').split('.');
    if (parts.length !== 3) {
      throw new UnauthorizedException('Sessão expirada.');
    }
    const [storeId, userId] = parts;
    const { dataSource, store } =
      await this.poolManager.getStoreDataSource(storeId);

    const tokenHash = this.hashRefreshToken(rawRefreshToken);
    const rtRepo = dataSource.getRepository(StoreRefreshToken);
    const record = await rtRepo.findOne({ where: { userId, tokenHash } });

    if (
      !record ||
      record.revokedAt ||
      record.expiresAt.getTime() <= Date.now()
    ) {
      throw new UnauthorizedException('Sessão expirada. Faça login novamente.');
    }

    record.revokedAt = new Date();
    await rtRepo.save(record);

    const user = await dataSource
      .getRepository(StoreUser)
      .findOne({ where: { id: userId, active: true } });
    if (!user) {
      throw new UnauthorizedException('Usuário inativo ou removido.');
    }

    const tokens = await this.issueStoreTokens(store, user);
    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
      },
    };
  }

  async storeChangePassword(
    storeId: string,
    userId: string,
    dto: ChangePasswordDto,
  ) {
    const { dataSource } = await this.poolManager.getStoreDataSource(storeId);
    const repo = dataSource.getRepository(StoreUser);
    const user = await repo.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Usuário não encontrado.');
    }

    const valid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!valid) {
      throw new BadRequestException('A senha atual está incorreta.');
    }

    user.passwordHash = await bcrypt.hash(dto.newPassword, 12);
    user.mustChangePassword = false;
    await repo.save(user);

    const auditRepo = dataSource.getRepository(StoreAuditLogEntity);
    await auditRepo.save(
      auditRepo.create({
        userIdentifier: user.email,
        userName: user.name,
        userRole: user.role,
        action: 'UPDATE',
        entity: 'Segurança / Senha',
        details: `Senha de acesso alterada pelo próprio usuário (${user.email}).`,
      }),
    );

    return { ok: true };
  }

  /**
   * "Entrar como a loja" (Suporte do Admin):
   * Registra obrigatoriamente TANTO no banco de controle QUANTO na auditoria da própria loja.
   */
  async createImpersonationSession(
    admin: { id: string; email: string; name: string },
    storeId: string,
    ipAddress?: string,
  ) {
    const { dataSource, store } = await this.poolManager.getStoreDataSource(
      storeId,
      { bypassSubscriptionBlock: true },
    );

    const ownerUser = await dataSource.getRepository(StoreUser).findOne({
      where: { role: 'OWNER' },
      order: { createdAt: 'ASC' },
    });
    if (!ownerUser) {
      throw new BadRequestException('Loja sem usuário proprietário configurado.');
    }

    // 1. Registra no banco de controle
    await this.controlDb.logAdminAction({
      adminId: admin.id,
      adminEmail: admin.email,
      action: 'SUPPORT_IMPERSONATE_STORE',
      targetStoreId: store.id,
      targetStoreName: store.companyName,
      details: {
        dbName: store.dbName,
        note: 'Administrador acessou a visão da loja em modo suporte.',
      },
      ipAddress: ipAddress || null,
    });

    // 2. Registra no log de auditoria DENTRO do banco da própria loja
    const auditRepo = dataSource.getRepository(StoreAuditLogEntity);
    await auditRepo.save(
      auditRepo.create({
        userIdentifier: admin.email,
        userName: `Suporte do Sistema (${admin.name})`,
        userRole: 'SUPPORT_ADMIN',
        action: 'SUPPORT_IMPERSONATION',
        entity: 'Acesso de Suporte',
        details: `Acesso administrativo de suporte iniciado por ${admin.email}.`,
        justification: 'Atendimento e suporte técnico ao assinante',
      }),
    );

    const tokens = await this.issueStoreTokens(store, ownerUser, admin.email);
    const subState = this.poolManager.evaluateSubscriptionState(store);

    return {
      accessToken: tokens.accessToken,
      user: {
        id: ownerUser.id,
        email: ownerUser.email,
        name: ownerUser.name,
        role: ownerUser.role,
        impersonatedByAdminEmail: admin.email,
      },
      store: {
        companyName: store.companyName,
        cnpj: store.cnpj,
        planName: store.planName,
        status: store.status,
        expiresAt: store.expiresAt,
        daysUntilExpiry: subState.daysUntilExpiry,
        inGracePeriod: subState.inGracePeriod,
      },
    };
  }
}
