import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import * as crypto from 'crypto';
import * as seedJson from './via-taqualito-2026.json';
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
} from '../database/store-entities';

@Injectable()
export class DemoSeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DemoSeedService.name);

  constructor(
    private readonly controlDb: ControlDatabaseService,
    private readonly provisioner: TenantProvisionerService,
    private readonly poolManager: TenantConnectionManager,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (process.env.SKIP_DEMO_SEED === 'true') return;

    const repo = this.controlDb.storesRepo();
    const demoCnpj = seedJson.company.cnpj; // 12345678000195 (CNPJ válido para demonstração)
    const exists = await repo.findOne({ where: { cnpj: demoCnpj } });
    if (exists) return;

    const demoPassword =
      process.env.DEMO_STORE_INITIAL_PASSWORD || 'Taqualito@2026';
    const storeId = crypto.randomUUID();
    const dbName = 'loja_viataqualito';
    const dbUser = 'usr_loja_viataqualito';

    const { dbPasswordEnc } =
      await this.provisioner.createIsolatedStoreDatabase({
        storeId,
        dbName,
        dbUser,
        companyName: seedJson.company.companyName,
        ownerEmail: seedJson.company.email,
        ownerName: seedJson.company.tradeName,
        ownerPlainPassword: demoPassword,
        initialYear: seedJson.company.year,
        initialBalanceCents: seedJson.company.initialBalanceCents,
      });

    await repo.save(
      repo.create({
        id: storeId,
        slug: 'via-taqualito',
        companyName: seedJson.company.companyName,
        tradeName: seedJson.company.tradeName,
        cnpj: demoCnpj,
        email: seedJson.company.email,
        phone: '(21) 99999-0000',
        planName: 'Plano Pro Mensal (Demonstração)',
        monthlyFeeCents: '14990',
        status: 'ACTIVE',
        expiresAt: '2027-12-31',
        gracePeriodDays: 3,
        dbName,
        dbUser,
        dbPasswordEnc,
        notes:
          'Loja de demonstração importada integralmente da PLANILHA DE FECHAMENTO 2026.ods',
      }),
    );

    const { dataSource } = await this.poolManager.getStoreDataSource(storeId, {
      bypassSubscriptionBlock: true,
    });

    await dataSource.transaction(async (manager) => {
      await manager.getRepository(StoreSetting).save({
        id: 1,
        companyName: seedJson.company.companyName,
        activeYear: 2026,
        initialBalanceCents: String(seedJson.company.initialBalanceCents),
      });

      await manager.getRepository(FiscalYear).save({
        year: 2026,
        initialBalanceCents: String(seedJson.company.initialBalanceCents),
        carryOverPreviousYear: false,
      });

      const pms = await manager.getRepository(PaymentMethodEntity).find();
      const pmByName = new Map<string, PaymentMethodEntity>();
      for (const pm of pms) pmByName.set(pm.name.trim(), pm);

      const dcRepo = manager.getRepository(DailyClosingEntity);
      const payRepo = manager.getRepository(DailyClosingPaymentEntity);

      for (const dcItem of seedJson.dailyClosings) {
        const dc = await dcRepo.save(
          dcRepo.create({
            date: dcItem.date,
            year: dcItem.year,
            month: dcItem.month,
            day: dcItem.day,
            cashEntryCents: String(dcItem.cashEntryCents || 0),
            reductionZCents: String(dcItem.reductionZCents || 0),
            notes: dcItem.notes || '',
            updatedByName: 'Importação Planilha 2026 (.ods)',
          }),
        );

        for (const [methodName, cents] of Object.entries(
          dcItem.payments || {},
        )) {
          const pm = pmByName.get(methodName.trim());
          if (pm && Number(cents) !== 0) {
            await payRepo.save({
              dailyClosingId: dc.id,
              paymentMethodId: pm.id,
              amountCents: String(cents),
            });
          }
        }
      }

      const expRepo = manager.getRepository(ExpenseEntity);
      for (const expItem of seedJson.expenses) {
        await expRepo.save(
          expRepo.create({
            date: expItem.date,
            year: expItem.year,
            month: expItem.month,
            day: expItem.day,
            supplier: expItem.supplier,
            invoiceNumber: expItem.invoiceNumber || '',
            invoiceDate: expItem.invoiceDate || '',
            category: expItem.category as 'CMV' | 'DIV',
            amountCents: String(expItem.amountCents),
            createdByName: 'Importação Planilha 2026 (.ods)',
          }),
        );
      }

      await manager.getRepository(StoreAuditLogEntity).save(
        manager.getRepository(StoreAuditLogEntity).create({
          userIdentifier: seedJson.company.email,
          userName: 'Importador Oficial ODS',
          userRole: 'OWNER',
          action: 'CREATE',
          entity: 'Importação Histórica 2026',
          details: `Base histórica 2026 importada da PLANILHA DE FECHAMENTO 2026.ods (${seedJson.dailyClosings.length} dias com movimento e ${seedJson.expenses.length} despesas CMV/DIV).`,
          justification: 'Carga inicial da loja de demonstração Via Taqualito',
        }),
      );
    });

    this.logger.log(
      `Loja de demonstração "Via Taqualito" importada no banco exclusivo "${dbName}" com 100% dos lançamentos de 2026.`,
    );
  }
}
