import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import {
  AdminAuditLog,
  AdminRefreshToken,
  AdminUser,
  CONTROL_ENTITIES,
  StoreMigrationLog,
  StoreRegistry,
  SubscriptionPayment,
  SystemSetting,
} from './control-entities';
import { CONTROL_MIGRATIONS } from './control-migrations/1700000001000-InitControlSchema';

@Injectable()
export class ControlDatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ControlDatabaseService.name);
  public dataSource: DataSource;

  async onModuleInit(): Promise<void> {
    const host = process.env.POSTGRES_HOST || '127.0.0.1';
    const port = parseInt(process.env.POSTGRES_PORT || '5432', 10);
    const username = process.env.POSTGRES_SUPERUSER || 'amg_pg_admin';
    const password = process.env.POSTGRES_SUPERPASSWORD || '';
    const database = process.env.CONTROL_DB_NAME || 'amg_control';

    this.dataSource = new DataSource({
      type: 'postgres',
      host,
      port,
      username,
      password,
      database,
      entities: CONTROL_ENTITIES,
      migrations: CONTROL_MIGRATIONS,
      synchronize: false,
      logging: false,
      extra: {
        max: 8,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000,
      },
    });

    await this.dataSource.initialize();
    await this.hardenSystemDatabases(database);
    await this.dataSource.runMigrations();
    await this.seedInitialControlData();
    this.logger.log(`Banco de controle "${database}" inicializado e protegido.`);
  }

  private async hardenSystemDatabases(controlDb: string): Promise<void> {
    if (!/^[a-z0-9_]+$/i.test(controlDb)) {
      throw new Error('Nome inválido do banco de controle.');
    }
    await this.dataSource.query(`REVOKE ALL ON DATABASE postgres FROM PUBLIC;`);
    await this.dataSource.query(
      `REVOKE ALL ON DATABASE "${controlDb}" FROM PUBLIC;`,
    );
    await this.dataSource.query(`REVOKE ALL ON SCHEMA public FROM PUBLIC;`);
  }

  private async seedInitialControlData(): Promise<void> {
    const settingsRepo = this.settingsRepo();
    const defaults: Array<{ key: string; value: any }> = [
      {
        key: 'billing_policy',
        value: {
          defaultGracePeriodDays: parseInt(
            process.env.DEFAULT_GRACE_PERIOD_DAYS || '3',
            10,
          ),
          expiryWarningDays: parseInt(
            process.env.EXPIRY_WARNING_DAYS || '5',
            10,
          ),
          provider: process.env.BILLING_PROVIDER || 'MANUAL',
        },
      },
    ];

    for (const item of defaults) {
      const exists = await settingsRepo.findOne({ where: { key: item.key } });
      if (!exists) {
        await settingsRepo.save(settingsRepo.create(item));
      }
    }

    const adminRepo = this.adminsRepo();
    const count = await adminRepo.count();
    if (count === 0) {
      const email = (
        process.env.INITIAL_ADMIN_EMAIL || 'admin@amgfechamento.com.br'
      )
        .trim()
        .toLowerCase();
      const name = (
        process.env.INITIAL_ADMIN_NAME || 'Administrador Master'
      ).trim();
      const initialPass = process.env.INITIAL_ADMIN_PASSWORD;

      if (!initialPass || initialPass.length < 10) {
        throw new Error(
          'INITIAL_ADMIN_PASSWORD ausente ou fraca demais (mínimo 10 caracteres). Configure via variável de ambiente.',
        );
      }

      const passwordHash = await bcrypt.hash(initialPass, 12);
      const admin = adminRepo.create({
        email,
        name,
        passwordHash,
        mustChangePassword: true,
      });
      await adminRepo.save(admin);

      await this.logAdminAction({
        adminId: admin.id,
        adminEmail: admin.email,
        action: 'BOOTSTRAP_ADMIN',
        details: {
          note: 'Administrador Master inicial provisionado com troca obrigatória de senha no primeiro acesso.',
        },
      });
      this.logger.log(`Administrador Master inicial criado (${email}).`);
    }
  }

  adminsRepo(): Repository<AdminUser> {
    return this.dataSource.getRepository(AdminUser);
  }

  adminRefreshTokensRepo(): Repository<AdminRefreshToken> {
    return this.dataSource.getRepository(AdminRefreshToken);
  }

  storesRepo(): Repository<StoreRegistry> {
    return this.dataSource.getRepository(StoreRegistry);
  }

  paymentsRepo(): Repository<SubscriptionPayment> {
    return this.dataSource.getRepository(SubscriptionPayment);
  }

  auditRepo(): Repository<AdminAuditLog> {
    return this.dataSource.getRepository(AdminAuditLog);
  }

  migrationsLogRepo(): Repository<StoreMigrationLog> {
    return this.dataSource.getRepository(StoreMigrationLog);
  }

  settingsRepo(): Repository<SystemSetting> {
    return this.dataSource.getRepository(SystemSetting);
  }

  async logAdminAction(params: {
    adminId?: string | null;
    adminEmail: string;
    action: string;
    targetStoreId?: string | null;
    targetStoreName?: string | null;
    details?: Record<string, any> | null;
    ipAddress?: string | null;
  }): Promise<void> {
    const repo = this.auditRepo();
    await repo.save(
      repo.create({
        adminId: params.adminId ?? null,
        adminEmail: params.adminEmail,
        action: params.action,
        targetStoreId: params.targetStoreId ?? null,
        targetStoreName: params.targetStoreName ?? null,
        details: params.details ?? null,
        ipAddress: params.ipAddress ?? null,
      }),
    );
  }

  async onModuleDestroy(): Promise<void> {
    if (this.dataSource?.isInitialized) {
      await this.dataSource.destroy();
    }
  }
}
