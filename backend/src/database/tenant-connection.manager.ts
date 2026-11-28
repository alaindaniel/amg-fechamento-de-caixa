import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { ControlDatabaseService } from './control-database.service';
import { STORE_ENTITIES } from './store-entities';
import { STORE_MIGRATIONS } from './store-migrations/1700000001000-InitStoreSchema';
import { decryptSecret } from '../common/crypto.util';
import type { StoreRegistry } from './control-entities';

interface ManagedStorePool {
  storeId: string;
  dbName: string;
  dbUser: string;
  dataSource: DataSource;
  lastUsedAt: number;
  createdAt: number;
}

@Injectable()
export class TenantConnectionManager implements OnModuleDestroy {
  private readonly logger = new Logger(TenantConnectionManager.name);
  private readonly pools = new Map<string, ManagedStorePool>();
  private readonly pendingInit = new Map<string, Promise<DataSource>>();

  private readonly maxConnectionsPerStore = parseInt(
    process.env.STORE_POOL_MAX_CONNECTIONS || '3',
    10,
  );
  private readonly idleTimeoutMs = parseInt(
    process.env.STORE_POOL_IDLE_TIMEOUT_MS || '30000',
    10,
  );
  private readonly maxActivePools = parseInt(
    process.env.MAX_ACTIVE_STORE_POOLS || '40',
    10,
  );
  private readonly reapAfterMs = parseInt(
    process.env.STORE_POOL_REAP_AFTER_MS || '180000',
    10,
  );

  constructor(private readonly controlDb: ControlDatabaseService) {}

  /**
   * Abre (ou reutiliza) o pool de conexões EXCLUSIVO do banco da loja,
   * autenticando no PostgreSQL sempre com o role exclusivo daquela loja (usr_loja_<id>).
   */
  async getStoreDataSource(
    storeId: string,
    options?: { bypassSubscriptionBlock?: boolean },
  ): Promise<{ dataSource: DataSource; store: StoreRegistry }> {
    const store = await this.controlDb
      .storesRepo()
      .findOne({ where: { id: storeId } });

    if (!store || store.status === 'DELETED') {
      throw new NotFoundException('Loja não encontrada ou removida.');
    }

    if (!options?.bypassSubscriptionBlock) {
      this.assertStoreAccessAllowed(store);
    }

    const existing = this.pools.get(store.id);
    if (existing && existing.dataSource.isInitialized) {
      existing.lastUsedAt = Date.now();
      return { dataSource: existing.dataSource, store };
    }

    let initPromise = this.pendingInit.get(store.id);
    if (!initPromise) {
      initPromise = this.createStorePool(store).finally(() => {
        this.pendingInit.delete(store.id);
      });
      this.pendingInit.set(store.id, initPromise);
    }

    const dataSource = await initPromise;
    return { dataSource, store };
  }

  public evaluateSubscriptionState(store: StoreRegistry): {
    allowed: boolean;
    effectiveStatus: string;
    daysUntilExpiry: number;
    inGracePeriod: boolean;
    reason?: string;
  } {
    if (store.status === 'DELETED') {
      return {
        allowed: false,
        effectiveStatus: 'DELETED',
        daysUntilExpiry: -999,
        inGracePeriod: false,
        reason: 'Esta loja foi encerrada.',
      };
    }

    if (store.status === 'BLOCKED') {
      return {
        allowed: false,
        effectiveStatus: 'BLOCKED',
        daysUntilExpiry: 0,
        inGracePeriod: false,
        reason:
          'O acesso desta loja está bloqueado temporariamente. Entre em contato com o suporte para regularização.',
      };
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();
    const expMs = new Date(`${store.expiresAt}T00:00:00Z`).getTime();
    const diffDays = Math.floor((expMs - todayMs) / (24 * 60 * 60 * 1000));
    const grace = store.gracePeriodDays ?? 3;

    if (store.status === 'EXPIRED' || diffDays < -grace) {
      return {
        allowed: false,
        effectiveStatus: 'EXPIRED',
        daysUntilExpiry: diffDays,
        inGracePeriod: false,
        reason:
          'Sua assinatura está vencida além do prazo de tolerância. Seus dados continuam salvos e seguros — regularize a mensalidade para liberar o acesso.',
      };
    }

    return {
      allowed: true,
      effectiveStatus: store.status,
      daysUntilExpiry: diffDays,
      inGracePeriod: diffDays < 0 && diffDays >= -grace,
    };
  }

  public assertStoreAccessAllowed(store: StoreRegistry): void {
    const check = this.evaluateSubscriptionState(store);
    if (!check.allowed) {
      throw new ForbiddenException({
        code: `STORE_${check.effectiveStatus}`,
        message: check.reason,
      });
    }
  }

  private async createStorePool(store: StoreRegistry): Promise<DataSource> {
    if (this.pools.size >= this.maxActivePools) {
      await this.evictLeastRecentlyUsedPool();
    }

    const host = process.env.POSTGRES_HOST || '127.0.0.1';
    const port = parseInt(process.env.POSTGRES_PORT || '5432', 10);
    const dbPassword = decryptSecret(store.dbPasswordEnc);

    const ds = new DataSource({
      type: 'postgres',
      host,
      port,
      database: store.dbName,
      username: store.dbUser,
      password: dbPassword,
      entities: STORE_ENTITIES,
      migrations: STORE_MIGRATIONS,
      synchronize: false,
      logging: false,
      extra: {
        max: this.maxConnectionsPerStore,
        idleTimeoutMillis: this.idleTimeoutMs,
        connectionTimeoutMillis: 5000,
        application_name: `amg_store_${store.dbName}`,
      },
    });

    await ds.initialize();
    const now = Date.now();
    this.pools.set(store.id, {
      storeId: store.id,
      dbName: store.dbName,
      dbUser: store.dbUser,
      dataSource: ds,
      lastUsedAt: now,
      createdAt: now,
    });
    return ds;
  }

  private async evictLeastRecentlyUsedPool(): Promise<void> {
    let oldestKey: string | null = null;
    let oldestTs = Infinity;
    for (const [key, entry] of this.pools.entries()) {
      if (entry.lastUsedAt < oldestTs) {
        oldestTs = entry.lastUsedAt;
        oldestKey = key;
      }
    }
    if (oldestKey) {
      await this.closeStorePool(oldestKey);
    }
  }

  async closeStorePool(storeId: string): Promise<void> {
    const entry = this.pools.get(storeId);
    if (!entry) return;
    this.pools.delete(storeId);
    if (entry.dataSource.isInitialized) {
      await entry.dataSource.destroy().catch((err) => {
        this.logger.warn(
          `Aviso ao fechar pool de ${entry.dbName}: ${err.message}`,
        );
      });
    }
  }

  @Interval(60000)
  async reapIdlePools(): Promise<number> {
    const now = Date.now();
    let closed = 0;
    for (const [storeId, entry] of this.pools.entries()) {
      if (now - entry.lastUsedAt >= this.reapAfterMs) {
        await this.closeStorePool(storeId);
        closed++;
      }
    }
    if (closed > 0) {
      this.logger.log(`Fechados ${closed} pools ociosos de lojas.`);
    }
    return closed;
  }

  getPoolStats() {
    return {
      activeStorePools: this.pools.size,
      maxActiveStorePools: this.maxActivePools,
      maxConnectionsPerStore: this.maxConnectionsPerStore,
      idleTimeoutMs: this.idleTimeoutMs,
      reapAfterMs: this.reapAfterMs,
      estimatedMaxPgConnectionsUsed:
        8 + this.maxActivePools * this.maxConnectionsPerStore,
      pools: Array.from(this.pools.values()).map((p) => ({
        storeId: p.storeId,
        dbName: p.dbName,
        dbUser: p.dbUser,
        idleForMs: Date.now() - p.lastUsedAt,
      })),
    };
  }

  async onModuleDestroy(): Promise<void> {
    const ids = Array.from(this.pools.keys());
    for (const id of ids) {
      await this.closeStorePool(id);
    }
  }
}
