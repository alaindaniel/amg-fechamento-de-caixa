import { Injectable, Logger } from '@nestjs/common';
import { Client } from 'pg';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { ControlDatabaseService } from './control-database.service';
import { TenantConnectionManager } from './tenant-connection.manager';
import {
  FiscalYear,
  PaymentMethodEntity,
  STORE_ENTITIES,
  StoreSetting,
  StoreUser,
} from './store-entities';
import { STORE_MIGRATIONS } from './store-migrations/1700000001000-InitStoreSchema';
import { DEFAULT_ODS_PAYMENT_METHODS } from './default-payment-methods';
import {
  decryptSecret,
  encryptSecret,
  generateRandomPassword,
} from '../common/crypto.util';
import type { StoreRegistry } from './control-entities';

const SAFE_PG_IDENTIFIER = /^[a-z][a-z0-9_]{3,55}$/;

@Injectable()
export class TenantProvisionerService {
  private readonly logger = new Logger(TenantProvisionerService.name);

  constructor(
    private readonly controlDb: ControlDatabaseService,
    private readonly poolManager: TenantConnectionManager,
  ) {}

  private createSuperClient(database = 'postgres'): Client {
    return new Client({
      host: process.env.POSTGRES_HOST || '127.0.0.1',
      port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
      user: process.env.POSTGRES_SUPERUSER || 'amg_pg_admin',
      password: process.env.POSTGRES_SUPERPASSWORD || '',
      database,
    });
  }

  private assertSafeIdentifier(identifier: string): void {
    if (!SAFE_PG_IDENTIFIER.test(identifier)) {
      throw new Error(`Identificador PostgreSQL inválido: "${identifier}"`);
    }
  }

  generateDatabaseNames(preferredSlug?: string): {
    dbName: string;
    dbUser: string;
  } {
    const cleanSlug = (preferredSlug || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 16);
    const rand = crypto.randomBytes(4).toString('hex');
    const suffix = cleanSlug ? `${cleanSlug}_${rand}` : rand;
    const dbName = `loja_${suffix}`;
    const dbUser = `usr_loja_${suffix}`;
    this.assertSafeIdentifier(dbName);
    this.assertSafeIdentifier(dbUser);
    return { dbName, dbUser };
  }

  /**
   * Cria um banco PostgreSQL físico individual + role exclusivo com permissão SOMENTE neste banco,
   * aplica todas as migrações como o próprio usuário da loja e popula as configurações iniciais.
   */
  async createIsolatedStoreDatabase(params: {
    storeId: string;
    dbName: string;
    dbUser: string;
    companyName: string;
    ownerEmail: string;
    ownerName: string;
    ownerPlainPassword: string;
    initialYear?: number;
    initialBalanceCents?: number;
    mustChangePassword?: boolean;
  }): Promise<{ dbPasswordEnc: string }> {
    this.assertSafeIdentifier(params.dbName);
    this.assertSafeIdentifier(params.dbUser);

    const dbPlainPassword = generateRandomPassword(28);
    const dbPasswordEnc = encryptSecret(dbPlainPassword);

    const pgAdmin = this.createSuperClient('postgres');
    await pgAdmin.connect();

    try {
      const escapedPass = dbPlainPassword.replace(/'/g, "''");
      // 1. Cria usuário exclusivo sem nenhum privilégio global
      await pgAdmin.query(
        `CREATE ROLE "${params.dbUser}" WITH LOGIN PASSWORD '${escapedPass}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION CONNECTION LIMIT 10;`,
      );

      // 2. Cria banco físico exclusivo pertencente a esse usuário
      await pgAdmin.query(
        `CREATE DATABASE "${params.dbName}" OWNER "${params.dbUser}" ENCODING 'UTF8';`,
      );

      // 3. Revoga qualquer acesso de PUBLIC neste banco e garante CONNECT exclusivo
      await pgAdmin.query(
        `REVOKE ALL ON DATABASE "${params.dbName}" FROM PUBLIC;`,
      );
      await pgAdmin.query(
        `GRANT CONNECT, TEMPORARY ON DATABASE "${params.dbName}" TO "${params.dbUser}";`,
      );
    } finally {
      await pgAdmin.end();
    }

    // 4. Endurece o schema public dentro do novo banco (somente o dbUser tem acesso)
    const pgStoreAdmin = this.createSuperClient(params.dbName);
    await pgStoreAdmin.connect();
    try {
      await pgStoreAdmin.query(`REVOKE ALL ON SCHEMA public FROM PUBLIC;`);
      await pgStoreAdmin.query(
        `GRANT ALL ON SCHEMA public TO "${params.dbUser}";`,
      );
    } finally {
      await pgStoreAdmin.end();
    }

    // 5. Conecta usando EXCLUSIVAMENTE o novo usuário da loja para rodar migrações e seed inicial
    const storeDs = new DataSource({
      type: 'postgres',
      host: process.env.POSTGRES_HOST || '127.0.0.1',
      port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
      database: params.dbName,
      username: params.dbUser,
      password: dbPlainPassword,
      entities: STORE_ENTITIES,
      migrations: STORE_MIGRATIONS,
      synchronize: false,
      logging: false,
    });

    await storeDs.initialize();
    try {
      const executed = await storeDs.runMigrations();
      for (const mig of executed) {
        await this.controlDb.migrationsLogRepo().save(
          this.controlDb.migrationsLogRepo().create({
            storeId: params.storeId,
            dbName: params.dbName,
            migrationName: mig.name,
            status: 'SUCCESS',
            errorMessage: null,
          }),
        );
      }

      const year = params.initialYear || 2026;
      const initBal = String(params.initialBalanceCents ?? 0);

      await storeDs.getRepository(StoreSetting).save({
        id: 1,
        companyName: params.companyName,
        activeYear: year,
        initialBalanceCents: initBal,
      });

      await storeDs.getRepository(FiscalYear).save({
        year,
        initialBalanceCents: initBal,
        carryOverPreviousYear: false,
      });

      const pmRepo = storeDs.getRepository(PaymentMethodEntity);
      for (const pm of DEFAULT_ODS_PAYMENT_METHODS) {
        await pmRepo.save(
          pmRepo.create({
            name: pm.name,
            type: pm.type,
            sortOrder: pm.sortOrder,
            active: true,
          }),
        );
      }

      const passwordHash = await bcrypt.hash(params.ownerPlainPassword, 12);
      await storeDs.getRepository(StoreUser).save(
        storeDs.getRepository(StoreUser).create({
          email: params.ownerEmail.trim().toLowerCase(),
          name: params.ownerName,
          role: 'OWNER',
          passwordHash,
          mustChangePassword: params.mustChangePassword ?? false,
          active: true,
        }),
      );
    } finally {
      await storeDs.destroy();
    }

    this.logger.log(
      `Banco isolado "${params.dbName}" + role "${params.dbUser}" provisionado com sucesso.`,
    );
    return { dbPasswordEnc };
  }

  /**
   * Percorre todos os bancos de lojas registrados no banco de controle e aplica migrações pendentes.
   * Se uma loja falhar, registra o erro e segue para as próximas sem derrubar nada.
   */
  async runMigrationsAcrossAllStores(): Promise<{
    totalStores: number;
    succeeded: number;
    failed: number;
    results: Array<{
      storeId: string;
      dbName: string;
      appliedMigrations: string[];
      error?: string;
    }>;
  }> {
    const stores = await this.controlDb
      .storesRepo()
      .createQueryBuilder('s')
      .where('s.status != :deleted', { deleted: 'DELETED' })
      .orderBy('s.created_at', 'ASC')
      .getMany();

    const results: Array<{
      storeId: string;
      dbName: string;
      appliedMigrations: string[];
      error?: string;
    }> = [];
    let succeeded = 0;
    let failed = 0;

    for (const store of stores) {
      try {
        const applied = await this.runMigrationsForSingleStore(store);
        succeeded++;
        results.push({
          storeId: store.id,
          dbName: store.dbName,
          appliedMigrations: applied,
        });
      } catch (err: any) {
        failed++;
        const msg = err?.message || String(err);
        this.logger.error(
          `Falha ao migrar loja ${store.dbName} (${store.id}): ${msg}`,
        );
        await this.controlDb.migrationsLogRepo().save(
          this.controlDb.migrationsLogRepo().create({
            storeId: store.id,
            dbName: store.dbName,
            migrationName: 'MIGRATION_BATCH_RUNNER',
            status: 'FAILED',
            errorMessage: msg,
          }),
        );
        results.push({
          storeId: store.id,
          dbName: store.dbName,
          appliedMigrations: [],
          error: msg,
        });
      }
    }

    return {
      totalStores: stores.length,
      succeeded,
      failed,
      results,
    };
  }

  async runMigrationsForSingleStore(store: StoreRegistry): Promise<string[]> {
    const dbPassword = decryptSecret(store.dbPasswordEnc);
    const ds = new DataSource({
      type: 'postgres',
      host: process.env.POSTGRES_HOST || '127.0.0.1',
      port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
      database: store.dbName,
      username: store.dbUser,
      password: dbPassword,
      entities: STORE_ENTITIES,
      migrations: STORE_MIGRATIONS,
      synchronize: false,
      logging: false,
    });

    await ds.initialize();
    try {
      const executed = await ds.runMigrations();
      const names: string[] = [];
      for (const mig of executed) {
        names.push(mig.name);
        await this.controlDb.migrationsLogRepo().save(
          this.controlDb.migrationsLogRepo().create({
            storeId: store.id,
            dbName: store.dbName,
            migrationName: mig.name,
            status: 'SUCCESS',
            errorMessage: null,
          }),
        );
      }
      return names;
    } finally {
      await ds.destroy();
    }
  }

  /**
   * Apaga por completo o banco PostgreSQL da loja e o usuário exclusivo dela.
   */
  async dropStoreDatabaseAndRole(
    storeId: string,
    dbName: string,
    dbUser: string,
  ): Promise<void> {
    this.assertSafeIdentifier(dbName);
    this.assertSafeIdentifier(dbUser);

    await this.poolManager.closeStorePool(storeId);

    const pgAdmin = this.createSuperClient('postgres');
    await pgAdmin.connect();
    try {
      await pgAdmin.query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid();`,
        [dbName],
      );
      await pgAdmin.query(`DROP DATABASE IF EXISTS "${dbName}";`);
      await pgAdmin.query(`DROP ROLE IF EXISTS "${dbUser}";`);
      this.logger.log(
        `Banco "${dbName}" e role "${dbUser}" removidos definitivamente do PostgreSQL.`,
      );
    } finally {
      await pgAdmin.end();
    }
  }
}
