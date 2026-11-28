import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';
import { execFile } from 'child_process';
import { promisify } from 'util';
import ExcelJS from 'exceljs';
import { ControlDatabaseService } from '../database/control-database.service';
import { TenantConnectionManager } from '../database/tenant-connection.manager';
import { TenantProvisionerService } from '../database/tenant-provisioner.service';
import {
  DailyClosingEntity,
  DailyClosingPaymentEntity,
  ExpenseEntity,
  FiscalYear,
  PaymentMethodEntity,
  StoreAuditLogEntity,
  StoreSetting,
  StoreUser,
} from '../database/store-entities';
import { centsToBrlNumber } from '../common/money.util';
import type { StoreRegistry } from '../database/control-entities';

const execFileAsync = promisify(execFile);

interface PortableStoreSnapshot {
  format: 'AMG_STORE_BACKUP_V1';
  createdAt: string;
  storeId: string;
  dbName: string;
  companyName: string;
  tables: {
    store_settings: StoreSetting[];
    fiscal_years: FiscalYear[];
    users: StoreUser[];
    payment_methods: PaymentMethodEntity[];
    daily_closings: DailyClosingEntity[];
    daily_closing_payments: DailyClosingPaymentEntity[];
    expenses: ExpenseEntity[];
    audit_logs: StoreAuditLogEntity[];
  };
}

@Injectable()
export class BackupService {
  private readonly logger = new Logger(BackupService.name);

  constructor(
    private readonly controlDb: ControlDatabaseService,
    private readonly poolManager: TenantConnectionManager,
    private readonly provisioner: TenantProvisionerService,
  ) {}

  getBackupRootDir(): string {
    return (
      process.env.BACKUP_DIR ||
      path.resolve(process.cwd(), 'backups')
    );
  }

  private ensureDirs(): { dailyDir: string; deletedDir: string } {
    const root = this.getBackupRootDir();
    const dailyDir = path.join(root, 'daily');
    const deletedDir = path.join(root, 'deleted_stores');
    fs.mkdirSync(dailyDir, { recursive: true });
    fs.mkdirSync(deletedDir, { recursive: true });
    return { dailyDir, deletedDir };
  }

  private async hasPgDumpBinary(): Promise<boolean> {
    try {
      await execFileAsync('pg_dump', ['--version']);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Gera backup individual de uma única loja (.backup.json.gz + .sql.gz via pg_dump quando disponível),
   * sem jamais tocar ou bloquear as demais lojas.
   */
  async backupSingleStore(
    store: StoreRegistry,
    folderType: 'daily' | 'deleted_stores' = 'daily',
  ): Promise<{ filePath: string; pgDumpPath?: string; sizeBytes: number }> {
    const { dailyDir, deletedDir } = this.ensureDirs();
    const targetDir = folderType === 'deleted_stores' ? deletedDir : dailyDir;
    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .slice(0, 19);
    const prefix =
      folderType === 'deleted_stores'
        ? `${store.dbName}_FINAL_${stamp}`
        : `${store.dbName}_${stamp}`;

    const { dataSource } = await this.poolManager.getStoreDataSource(store.id, {
      bypassSubscriptionBlock: true,
    });

    const snapshot: PortableStoreSnapshot = {
      format: 'AMG_STORE_BACKUP_V1',
      createdAt: new Date().toISOString(),
      storeId: store.id,
      dbName: store.dbName,
      companyName: store.companyName,
      tables: {
        store_settings: await dataSource.getRepository(StoreSetting).find(),
        fiscal_years: await dataSource.getRepository(FiscalYear).find(),
        users: await dataSource.getRepository(StoreUser).find(),
        payment_methods: await dataSource
          .getRepository(PaymentMethodEntity)
          .find({ order: { sortOrder: 'ASC' } }),
        daily_closings: await dataSource
          .getRepository(DailyClosingEntity)
          .find({ order: { date: 'ASC' } }),
        daily_closing_payments: await dataSource
          .getRepository(DailyClosingPaymentEntity)
          .find(),
        expenses: await dataSource
          .getRepository(ExpenseEntity)
          .find({ order: { date: 'ASC' } }),
        audit_logs: await dataSource
          .getRepository(StoreAuditLogEntity)
          .find({ order: { createdAt: 'ASC' } }),
      },
    };

    const jsonGzPath = path.join(targetDir, `${prefix}.backup.json.gz`);
    const compressed = zlib.gzipSync(
      Buffer.from(JSON.stringify(snapshot), 'utf8'),
    );
    fs.writeFileSync(jsonGzPath, compressed);

    let pgDumpPath: string | undefined;
    if (await this.hasPgDumpBinary()) {
      const sqlGzPath = path.join(targetDir, `${prefix}.sql.gz`);
      const { stdout } = await execFileAsync(
        'pg_dump',
        [
          '-h',
          process.env.POSTGRES_HOST || '127.0.0.1',
          '-p',
          process.env.POSTGRES_PORT || '5432',
          '-U',
          process.env.POSTGRES_SUPERUSER || 'amg_pg_admin',
          '--no-owner',
          '--no-privileges',
          store.dbName,
        ],
        {
          env: {
            ...process.env,
            PGPASSWORD: process.env.POSTGRES_SUPERPASSWORD || '',
          },
          maxBuffer: 50 * 1024 * 1024,
        },
      );
      fs.writeFileSync(sqlGzPath, zlib.gzipSync(Buffer.from(stdout, 'utf8')));
      pgDumpPath = sqlGzPath;
    }

    const stat = fs.statSync(jsonGzPath);
    return {
      filePath: jsonGzPath,
      pgDumpPath,
      sizeBytes: stat.size,
    };
  }

  /**
   * Faz backup separado do banco de controle (amg_control).
   */
  async backupControlDatabase(): Promise<{ filePath: string; sizeBytes: number }> {
    const { dailyDir } = this.ensureDirs();
    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .slice(0, 19);
    const controlDbName = process.env.CONTROL_DB_NAME || 'amg_control';

    const payload = {
      format: 'AMG_CONTROL_BACKUP_V1',
      createdAt: new Date().toISOString(),
      database: controlDbName,
      tables: {
        admins: await this.controlDb.adminsRepo().find(),
        stores: await this.controlDb.storesRepo().find(),
        subscription_payments: await this.controlDb.paymentsRepo().find(),
        admin_audit_logs: await this.controlDb.auditRepo().find(),
        store_migrations_log: await this.controlDb.migrationsLogRepo().find(),
        system_settings: await this.controlDb.settingsRepo().find(),
      },
    };

    const filePath = path.join(
      dailyDir,
      `${controlDbName}_${stamp}.backup.json.gz`,
    );
    fs.writeFileSync(
      filePath,
      zlib.gzipSync(Buffer.from(JSON.stringify(payload), 'utf8')),
    );

    if (await this.hasPgDumpBinary()) {
      const sqlGzPath = path.join(dailyDir, `${controlDbName}_${stamp}.sql.gz`);
      const { stdout } = await execFileAsync(
        'pg_dump',
        [
          '-h',
          process.env.POSTGRES_HOST || '127.0.0.1',
          '-p',
          process.env.POSTGRES_PORT || '5432',
          '-U',
          process.env.POSTGRES_SUPERUSER || 'amg_pg_admin',
          '--no-owner',
          '--no-privileges',
          controlDbName,
        ],
        {
          env: {
            ...process.env,
            PGPASSWORD: process.env.POSTGRES_SUPERPASSWORD || '',
          },
          maxBuffer: 50 * 1024 * 1024,
        },
      );
      fs.writeFileSync(sqlGzPath, zlib.gzipSync(Buffer.from(stdout, 'utf8')));
    }

    return { filePath, sizeBytes: fs.statSync(filePath).size };
  }

  /**
   * Restaura UMA única loja a partir do arquivo de backup dela sem afetar nenhuma outra loja!
   */
  async restoreSingleStoreFromBackup(
    storeId: string,
    backupFileNameOrPath: string,
  ): Promise<{ restoredStoreId: string; dbName: string; restoredRows: Record<string, number> }> {
    const store = await this.controlDb
      .storesRepo()
      .findOne({ where: { id: storeId } });
    if (!store || store.status === 'DELETED') {
      throw new NotFoundException('Loja não encontrada para restauração.');
    }

    const { dailyDir, deletedDir } = this.ensureDirs();
    let resolvedPath = backupFileNameOrPath;
    if (!path.isAbsolute(resolvedPath)) {
      const candidateDaily = path.join(dailyDir, path.basename(resolvedPath));
      const candidateDeleted = path.join(
        deletedDir,
        path.basename(resolvedPath),
      );
      if (fs.existsSync(candidateDaily)) resolvedPath = candidateDaily;
      else if (fs.existsSync(candidateDeleted)) resolvedPath = candidateDeleted;
    }

    if (!fs.existsSync(resolvedPath)) {
      throw new NotFoundException(
        `Arquivo de backup não encontrado: ${path.basename(backupFileNameOrPath)}`,
      );
    }

    const rawBuffer = fs.readFileSync(resolvedPath);
    const uncompressed = zlib.gunzipSync(rawBuffer).toString('utf8');
    const snapshot: PortableStoreSnapshot = JSON.parse(uncompressed);

    if (snapshot.format !== 'AMG_STORE_BACKUP_V1') {
      throw new BadRequestException('Formato de arquivo de backup inválido.');
    }
    if (snapshot.dbName !== store.dbName) {
      throw new BadRequestException(
        `Este backup pertence ao banco "${snapshot.dbName}" e não pode ser restaurado no banco "${store.dbName}".`,
      );
    }

    // Fecha pool apenas desta loja (as demais lojas continuam conectadas normalmente!)
    await this.poolManager.closeStorePool(store.id);

    // Reconecta apenas no banco desta loja e restaura em transação atômica
    const { dataSource } = await this.poolManager.getStoreDataSource(store.id, {
      bypassSubscriptionBlock: true,
    });

    await dataSource.transaction(async (manager) => {
      await manager.query(`DELETE FROM "daily_closing_payments";`);
      await manager.query(`DELETE FROM "daily_closings";`);
      await manager.query(`DELETE FROM "expenses";`);
      await manager.query(`DELETE FROM "payment_methods";`);
      await manager.query(`DELETE FROM "refresh_tokens";`);
      await manager.query(`DELETE FROM "users";`);
      await manager.query(`DELETE FROM "fiscal_years";`);
      await manager.query(`DELETE FROM "store_settings";`);
      await manager.query(`DELETE FROM "audit_logs";`);

      if (snapshot.tables.store_settings?.length) {
        await manager
          .getRepository(StoreSetting)
          .save(snapshot.tables.store_settings);
      }
      if (snapshot.tables.fiscal_years?.length) {
        await manager
          .getRepository(FiscalYear)
          .save(snapshot.tables.fiscal_years);
      }
      if (snapshot.tables.users?.length) {
        await manager.getRepository(StoreUser).save(snapshot.tables.users);
      }
      if (snapshot.tables.payment_methods?.length) {
        await manager
          .getRepository(PaymentMethodEntity)
          .save(snapshot.tables.payment_methods);
      }
      if (snapshot.tables.daily_closings?.length) {
        await manager
          .getRepository(DailyClosingEntity)
          .save(snapshot.tables.daily_closings);
      }
      if (snapshot.tables.daily_closing_payments?.length) {
        await manager
          .getRepository(DailyClosingPaymentEntity)
          .save(snapshot.tables.daily_closing_payments);
      }
      if (snapshot.tables.expenses?.length) {
        await manager
          .getRepository(ExpenseEntity)
          .save(snapshot.tables.expenses);
      }
      if (snapshot.tables.audit_logs?.length) {
        await manager
          .getRepository(StoreAuditLogEntity)
          .save(snapshot.tables.audit_logs);
      }
    });

    // Reaplica eventuais migrações mais novas
    await this.provisioner.runMigrationsForSingleStore(store);

    return {
      restoredStoreId: store.id,
      dbName: store.dbName,
      restoredRows: {
        users: snapshot.tables.users?.length || 0,
        paymentMethods: snapshot.tables.payment_methods?.length || 0,
        dailyClosings: snapshot.tables.daily_closings?.length || 0,
        expenses: snapshot.tables.expenses?.length || 0,
      },
    };
  }

  listStoreBackups(dbName: string): Array<{
    fileName: string;
    sizeBytes: number;
    createdAt: string;
  }> {
    const { dailyDir } = this.ensureDirs();
    const files = fs
      .readdirSync(dailyDir)
      .filter(
        (f) => f.startsWith(`${dbName}_`) && f.endsWith('.backup.json.gz'),
      );
    return files
      .map((fileName) => {
        const st = fs.statSync(path.join(dailyDir, fileName));
        return {
          fileName,
          sizeBytes: st.size,
          createdAt: st.mtime.toISOString(),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /**
   * Rotina automática diária às 03:00 (horário do servidor):
   * - Faz backup do banco de controle + backup individual de cada loja
   * - Aplica retenção de 14 dias nos backups diários e 30 dias nos backups finais de lojas excluídas
   */
  @Cron('0 3 * * *')
  async runDailyBackupAndRetention() {
    const { dailyDir, deletedDir } = this.ensureDirs();
    const controlResult = await this.backupControlDatabase();

    const stores = await this.controlDb
      .storesRepo()
      .createQueryBuilder('s')
      .where('s.status != :deleted', { deleted: 'DELETED' })
      .getMany();

    const storeResults: Array<{
      storeId: string;
      dbName: string;
      filePath?: string;
      error?: string;
    }> = [];

    for (const store of stores) {
      try {
        const res = await this.backupSingleStore(store, 'daily');
        storeResults.push({
          storeId: store.id,
          dbName: store.dbName,
          filePath: res.filePath,
        });
      } catch (err: any) {
        storeResults.push({
          storeId: store.id,
          dbName: store.dbName,
          error: err?.message || String(err),
        });
      }
    }

    const dailyRetentionDays = parseInt(
      process.env.BACKUP_RETENTION_DAYS || '14',
      10,
    );
    const deletedRetentionDays = parseInt(
      process.env.DELETED_STORE_BACKUP_RETENTION_DAYS || '30',
      10,
    );

    const purgedDaily = this.purgeOldFiles(dailyDir, dailyRetentionDays);
    const purgedDeleted = this.purgeOldFiles(deletedDir, deletedRetentionDays);

    this.logger.log(
      `Backup diário concluído: controle + ${storeResults.length} loja(s). Removidos por retenção: ${purgedDaily} diários, ${purgedDeleted} excluídos.`,
    );

    return {
      controlBackup: controlResult.filePath,
      storesBackedUp: storeResults.filter((s) => !s.error).length,
      storeFailures: storeResults.filter((s) => s.error).length,
      storeResults,
      purgedDaily,
      purgedDeleted,
    };
  }

  private purgeOldFiles(dir: string, retentionDays: number): number {
    if (!fs.existsSync(dir)) return 0;
    const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    let removed = 0;
    for (const f of fs.readdirSync(dir)) {
      const full = path.join(dir, f);
      const st = fs.statSync(full);
      if (st.isFile() && st.mtimeMs < cutoff) {
        fs.unlinkSync(full);
        removed++;
      }
    }
    return removed;
  }

  /**
   * Exportação completa dos dados de uma loja em JSON ou Excel (.xlsx) a pedido dela ou do admin.
   */
  async exportStoreJson(storeId: string) {
    const { dataSource, store } = await this.poolManager.getStoreDataSource(
      storeId,
      { bypassSubscriptionBlock: true },
    );

    const settings = await dataSource
      .getRepository(StoreSetting)
      .findOne({ where: { id: 1 } });
    const paymentMethods = await dataSource
      .getRepository(PaymentMethodEntity)
      .find({ order: { sortOrder: 'ASC' } });
    const closings = await dataSource
      .getRepository(DailyClosingEntity)
      .find({ order: { date: 'ASC' } });
    const payments = await dataSource
      .getRepository(DailyClosingPaymentEntity)
      .find();
    const expenses = await dataSource
      .getRepository(ExpenseEntity)
      .find({ order: { date: 'ASC' } });
    const auditLogs = await dataSource
      .getRepository(StoreAuditLogEntity)
      .find({ order: { createdAt: 'DESC' } });

    return {
      exportedAt: new Date().toISOString(),
      company: {
        companyName: settings?.companyName || store.companyName,
        cnpj: store.cnpj,
        activeYear: settings?.activeYear || 2026,
        initialBalanceBrl: centsToBrlNumber(settings?.initialBalanceCents || 0),
      },
      paymentMethods: paymentMethods.map((pm) => ({
        id: pm.id,
        name: pm.name,
        type: pm.type,
        active: pm.active,
      })),
      dailyClosings: closings.map((dc) => {
        const dcPays = payments.filter((p) => p.dailyClosingId === dc.id);
        const byMethod: Record<string, number> = {};
        for (const p of dcPays) {
          const pm = paymentMethods.find((m) => m.id === p.paymentMethodId);
          if (pm && Number(p.amountCents) !== 0) {
            byMethod[pm.name] = centsToBrlNumber(p.amountCents);
          }
        }
        return {
          date: dc.date,
          cashEntryBrl: centsToBrlNumber(dc.cashEntryCents),
          reductionZBrl: centsToBrlNumber(dc.reductionZCents),
          notes: dc.notes,
          paymentsBrl: byMethod,
        };
      }),
      expenses: expenses.map((e) => ({
        date: e.date,
        supplier: e.supplier,
        invoiceNumber: e.invoiceNumber,
        invoiceDate: e.invoiceDate,
        category: e.category,
        amountBrl: centsToBrlNumber(e.amountCents),
      })),
      auditLogs: auditLogs.map((l) => ({
        createdAt: l.createdAt,
        userName: l.userName,
        action: l.action,
        entity: l.entity,
        details: l.details,
        justification: l.justification,
      })),
    };
  }

  async exportStoreExcelBuffer(storeId: string): Promise<Buffer> {
    const data = await this.exportStoreJson(storeId);
    const wb = new ExcelJS.Workbook();
    wb.creator = 'AMG Fechamento de Caixa';
    wb.created = new Date();

    const wsClosings = wb.addWorksheet('Fechamentos Diários');
    const pmNames = data.paymentMethods.map((p) => p.name);
    wsClosings.columns = [
      { header: 'Data', key: 'date', width: 14 },
      { header: 'Entrada Caixa (R$)', key: 'cashEntryBrl', width: 18 },
      { header: 'Redução Z (R$)', key: 'reductionZBrl', width: 18 },
      ...pmNames.map((name) => ({ header: name, key: `pm_${name}`, width: 16 })),
      { header: 'Observações', key: 'notes', width: 32 },
    ];
    wsClosings.getRow(1).font = { bold: true };

    for (const dc of data.dailyClosings) {
      const row: Record<string, any> = {
        date: dc.date,
        cashEntryBrl: dc.cashEntryBrl,
        reductionZBrl: dc.reductionZBrl,
        notes: dc.notes,
      };
      for (const name of pmNames) {
        row[`pm_${name}`] = dc.paymentsBrl[name] || 0;
      }
      wsClosings.addRow(row);
    }

    const wsExpenses = wb.addWorksheet('Despesas CMV e DIV');
    wsExpenses.columns = [
      { header: 'Data', key: 'date', width: 14 },
      { header: 'Fornecedor / Descrição', key: 'supplier', width: 42 },
      { header: 'Nº Nota', key: 'invoiceNumber', width: 14 },
      { header: 'Emissão', key: 'invoiceDate', width: 14 },
      { header: 'Classificação', key: 'category', width: 14 },
      { header: 'Valor (R$)', key: 'amountBrl', width: 16 },
    ];
    wsExpenses.getRow(1).font = { bold: true };
    for (const exp of data.expenses) {
      wsExpenses.addRow(exp);
    }

    const wsAudit = wb.addWorksheet('Auditoria Antifraude');
    wsAudit.columns = [
      { header: 'Data/Hora', key: 'createdAt', width: 24 },
      { header: 'Operador', key: 'userName', width: 28 },
      { header: 'Ação', key: 'action', width: 16 },
      { header: 'Item', key: 'entity', width: 22 },
      { header: 'Detalhes', key: 'details', width: 50 },
      { header: 'Justificativa', key: 'justification', width: 40 },
    ];
    wsAudit.getRow(1).font = { bold: true };
    for (const log of data.auditLogs) {
      wsAudit.addRow(log);
    }

    const arrBuf = await wb.xlsx.writeBuffer();
    return Buffer.from(arrBuf);
  }
}
