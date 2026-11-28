import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { ControlDatabaseService } from '../database/control-database.service';
import { TenantConnectionManager } from '../database/tenant-connection.manager';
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
import {
  centsToBrlNumber,
  formatCentsBrl,
  parseMoneyToCents,
} from '../common/money.util';
import type { StoreRegistry } from '../database/control-entities';
import type {
  BatchSpreadsheetSyncDto,
  CreateExpenseDto,
  CreatePaymentMethodDto,
  CreateStoreUserDto,
  DeleteExpenseDto,
  UpdateExpenseDto,
  UpdatePaymentMethodDto,
  UpdateStoreSettingsDto,
  UpdateStoreUserDto,
  UpsertSpreadsheetCellDto,
} from './store.dto';

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function parseIsoDateParts(dateStr: string): {
  year: number;
  month: number;
  day: number;
} {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!m) {
    throw new BadRequestException(
      `Data inválida "${dateStr}". Use o formato AAAA-MM-DD.`,
    );
  }
  const year = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const day = parseInt(m[3], 10);
  const maxDay = getDaysInMonth(year, month);
  if (month < 1 || month > 12 || day < 1 || day > maxDay) {
    throw new BadRequestException(`Data inexistente no calendário: "${dateStr}".`);
  }
  return { year, month, day };
}

@Injectable()
export class StoreService {
  constructor(
    private readonly controlDb: ControlDatabaseService,
    private readonly poolManager: TenantConnectionManager,
  ) {}

  // =========================================================================
  // CONTEXTO DA LOJA, EXERCÍCIO E AVISO DE VENCIMENTO
  // =========================================================================
  async getStoreContext(
    ds: DataSource,
    store: StoreRegistry,
    user: {
      id: string;
      email: string;
      name: string;
      role: 'OWNER' | 'OPERATOR';
      impersonatedByAdminEmail?: string | null;
    },
  ) {
    const settingsRepo = ds.getRepository(StoreSetting);
    let settings = await settingsRepo.findOne({ where: { id: 1 } });
    if (!settings) {
      settings = await settingsRepo.save({
        id: 1,
        companyName: store.companyName,
        activeYear: 2026,
        initialBalanceCents: '0',
      });
    }

    const fiscalYears = await ds
      .getRepository(FiscalYear)
      .find({ order: { year: 'ASC' } });
    const activeFy = fiscalYears.find((f) => f.year === settings!.activeYear);
    const initialBalanceCents = Number(
      activeFy?.initialBalanceCents ?? settings.initialBalanceCents ?? 0,
    );

    const subEval = this.poolManager.evaluateSubscriptionState(store);
    const policyRow = await this.controlDb
      .settingsRepo()
      .findOne({ where: { key: 'billing_policy' } });
    const warningDays = policyRow?.value?.expiryWarningDays ?? 5;

    return {
      company: {
        name: settings.companyName,
        cnpj: store.cnpj,
        activeYear: settings.activeYear,
        availableYears: Array.from(
          new Set([
            ...fiscalYears.map((f) => f.year),
            settings.activeYear,
            new Date().getFullYear(),
          ]),
        ).sort((a, b) => a - b),
        initialBalanceCents,
        initialBalanceBrl: centsToBrlNumber(initialBalanceCents),
      },
      user,
      subscription: {
        planName: store.planName,
        monthlyFeeCents: Number(store.monthlyFeeCents),
        monthlyFeeBrl: centsToBrlNumber(store.monthlyFeeCents),
        status: store.status,
        expiresAt: store.expiresAt,
        gracePeriodDays: store.gracePeriodDays,
        daysUntilExpiry: subEval.daysUntilExpiry,
        inGracePeriod: subEval.inGracePeriod,
        showExpiryWarning:
          subEval.daysUntilExpiry <= warningDays && subEval.allowed,
      },
    };
  }

  async updateSettings(
    ds: DataSource,
    user: { email: string; name: string; role: string },
    dto: UpdateStoreSettingsDto,
  ) {
    const settingsRepo = ds.getRepository(StoreSetting);
    const fyRepo = ds.getRepository(FiscalYear);
    const prev = await settingsRepo.findOne({ where: { id: 1 } });

    let initBalCents = parseMoneyToCents(dto.initialBalanceInput);
    if (dto.carryOverPreviousYear) {
      const prevYearSummary = await this.computeAnnualData(
        ds,
        dto.activeYear - 1,
      );
      initBalCents = prevYearSummary.yearEndBalanceCents;
    }

    await fyRepo.save({
      year: dto.activeYear,
      initialBalanceCents: String(initBalCents),
      carryOverPreviousYear: Boolean(dto.carryOverPreviousYear),
    });

    const saved = await settingsRepo.save({
      id: 1,
      companyName: dto.companyName.trim(),
      activeYear: dto.activeYear,
      initialBalanceCents: String(initBalCents),
    });

    await ds.getRepository(StoreAuditLogEntity).save(
      ds.getRepository(StoreAuditLogEntity).create({
        userIdentifier: user.email,
        userName: user.name,
        userRole: user.role,
        action: 'SETTINGS',
        entity: 'Configuração da Empresa',
        details: `Configurações atualizadas: ${saved.companyName} | Ano ${saved.activeYear} | Saldo Inicial ${formatCentsBrl(initBalCents)}`,
        previousValue: prev
          ? `${prev.companyName} (${prev.activeYear}) - ${formatCentsBrl(prev.initialBalanceCents)}`
          : null,
        newValue: `${saved.companyName} (${saved.activeYear}) - ${formatCentsBrl(initBalCents)}`,
      }),
    );

    return {
      companyName: saved.companyName,
      activeYear: saved.activeYear,
      initialBalanceCents: initBalCents,
      initialBalanceBrl: centsToBrlNumber(initBalCents),
    };
  }

  // =========================================================================
  // USUÁRIOS INTERNOS DA LOJA (PROPRIETÁRIO E OPERADORES DE CAIXA)
  // =========================================================================
  async listStoreUsers(ds: DataSource) {
    const users = await ds
      .getRepository(StoreUser)
      .find({ order: { createdAt: 'ASC' } });
    return users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      active: u.active,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
    }));
  }

  async createStoreUser(
    ds: DataSource,
    actor: { email: string; name: string; role: string },
    dto: CreateStoreUserDto,
  ) {
    const repo = ds.getRepository(StoreUser);
    const email = dto.email.trim().toLowerCase();
    const exists = await repo.findOne({ where: { email } });
    if (exists) {
      throw new BadRequestException(
        'Já existe um usuário com este e-mail nesta loja.',
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const created = await repo.save(
      repo.create({
        name: dto.name.trim(),
        email,
        role: dto.role,
        passwordHash,
        active: true,
      }),
    );

    await ds.getRepository(StoreAuditLogEntity).save(
      ds.getRepository(StoreAuditLogEntity).create({
        userIdentifier: actor.email,
        userName: actor.name,
        userRole: actor.role,
        action: 'USER_MGMT',
        entity: 'Operador / Usuário',
        entityId: created.id,
        details: `Usuário criado: ${created.name} (${created.email}) com perfil ${created.role}.`,
      }),
    );

    return {
      id: created.id,
      name: created.name,
      email: created.email,
      role: created.role,
      active: created.active,
    };
  }

  async updateStoreUser(
    ds: DataSource,
    actor: { email: string; name: string; role: string },
    targetId: string,
    dto: UpdateStoreUserDto,
  ) {
    const repo = ds.getRepository(StoreUser);
    const target = await repo.findOne({ where: { id: targetId } });
    if (!target) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    if (dto.name !== undefined) target.name = dto.name.trim();
    if (dto.role !== undefined) target.role = dto.role;
    if (dto.active !== undefined) target.active = dto.active;
    if (dto.newPassword) {
      target.passwordHash = await bcrypt.hash(dto.newPassword, 12);
      target.failedAttempts = 0;
      target.lockedUntil = null;
    }

    await repo.save(target);

    await ds.getRepository(StoreAuditLogEntity).save(
      ds.getRepository(StoreAuditLogEntity).create({
        userIdentifier: actor.email,
        userName: actor.name,
        userRole: actor.role,
        action: 'USER_MGMT',
        entity: 'Operador / Usuário',
        entityId: target.id,
        details: `Usuário atualizado: ${target.name} (${target.email})${dto.newPassword ? ' [senha redefinida]' : ''}.`,
      }),
    );

    return {
      id: target.id,
      name: target.name,
      email: target.email,
      role: target.role,
      active: target.active,
    };
  }

  // =========================================================================
  // FORMAS DE PAGAMENTO
  // =========================================================================
  async listPaymentMethods(ds: DataSource) {
    return ds
      .getRepository(PaymentMethodEntity)
      .find({ order: { sortOrder: 'ASC', name: 'ASC' } });
  }

  async createPaymentMethod(
    ds: DataSource,
    actor: { email: string; name: string; role: string },
    dto: CreatePaymentMethodDto,
  ) {
    const repo = ds.getRepository(PaymentMethodEntity);
    const name = dto.name.trim();
    const exists = await repo.findOne({ where: { name } });
    if (exists) {
      throw new BadRequestException(
        'Já existe uma forma de pagamento com este nome.',
      );
    }
    const count = await repo.count();
    const created = await repo.save(
      repo.create({
        name,
        type: dto.type,
        sortOrder: count + 1,
        active: true,
      }),
    );

    await ds.getRepository(StoreAuditLogEntity).save(
      ds.getRepository(StoreAuditLogEntity).create({
        userIdentifier: actor.email,
        userName: actor.name,
        userRole: actor.role,
        action: 'CREATE',
        entity: 'Forma de Pagamento',
        entityId: created.id,
        details: `Nova forma de pagamento adicionada: ${created.name} [${created.type}].`,
      }),
    );

    return created;
  }

  async updatePaymentMethod(
    ds: DataSource,
    actor: { email: string; name: string; role: string },
    id: string,
    dto: UpdatePaymentMethodDto,
  ) {
    const repo = ds.getRepository(PaymentMethodEntity);
    const pm = await repo.findOne({ where: { id } });
    if (!pm) {
      throw new NotFoundException('Forma de pagamento não encontrada.');
    }
    if (pm.name === 'Dinheiro' && dto.active === false) {
      throw new BadRequestException(
        'A coluna "Dinheiro" faz parte do cálculo de saldo em espécie e não pode ser desativada.',
      );
    }

    if (dto.name !== undefined) pm.name = dto.name.trim();
    if (dto.type !== undefined) pm.type = dto.type;
    if (dto.active !== undefined) pm.active = dto.active;
    if (dto.sortOrder !== undefined) pm.sortOrder = dto.sortOrder;

    const saved = await repo.save(pm);
    await ds.getRepository(StoreAuditLogEntity).save(
      ds.getRepository(StoreAuditLogEntity).create({
        userIdentifier: actor.email,
        userName: actor.name,
        userRole: actor.role,
        action: 'UPDATE',
        entity: 'Forma de Pagamento',
        entityId: saved.id,
        details: `Forma de pagamento "${saved.name}" atualizada (ativa: ${saved.active ? 'Sim' : 'Não'}).`,
      }),
    );
    return saved;
  }

  // =========================================================================
  // MOTOR DE CÁLCULO ANUAL / MENSAL / DIÁRIO EM CENTAVOS INTEIROS (100% ODS)
  // =========================================================================
  async computeAnnualData(ds: DataSource, year: number) {
    const settings = await ds
      .getRepository(StoreSetting)
      .findOne({ where: { id: 1 } });
    const fy = await ds.getRepository(FiscalYear).findOne({ where: { year } });
    const yearInitialBalanceCents = Number(
      fy?.initialBalanceCents ?? settings?.initialBalanceCents ?? 0,
    );

    const paymentMethods = await ds
      .getRepository(PaymentMethodEntity)
      .find({ order: { sortOrder: 'ASC', name: 'ASC' } });

    const closings = await ds
      .getRepository(DailyClosingEntity)
      .find({ where: { year }, order: { date: 'ASC' } });

    const closingIds = closings.map((c) => c.id);
    let allPayments: DailyClosingPaymentEntity[] = [];
    if (closingIds.length > 0) {
      allPayments = await ds
        .getRepository(DailyClosingPaymentEntity)
        .createQueryBuilder('p')
        .where('p.daily_closing_id IN (:...ids)', { ids: closingIds })
        .getMany();
    }

    const expenses = await ds
      .getRepository(ExpenseEntity)
      .find({ where: { year }, order: { date: 'ASC', createdAt: 'ASC' } });

    const closingByDate = new Map<string, DailyClosingEntity>();
    for (const c of closings) closingByDate.set(c.date, c);

    const paymentsByClosingId = new Map<string, Map<string, number>>();
    for (const p of allPayments) {
      let map = paymentsByClosingId.get(p.dailyClosingId);
      if (!map) {
        map = new Map();
        paymentsByClosingId.set(p.dailyClosingId, map);
      }
      map.set(p.paymentMethodId, Number(p.amountCents || 0));
    }

    const expensesByDate = new Map<string, ExpenseEntity[]>();
    for (const e of expenses) {
      const list = expensesByDate.get(e.date) || [];
      list.push(e);
      expensesByDate.set(e.date, list);
    }

    const cashMethod = paymentMethods.find(
      (m) => m.name.toLowerCase() === 'dinheiro' || m.type === 'CASH',
    );

    let runningBalanceCents = yearInitialBalanceCents;
    const monthsData: Array<{
      month: number;
      monthCode: string;
      monthName: string;
      daysInMonth: number;
      activeSalesDays: number;
      initialBalanceCents: number;
      totalSalesCents: number;
      totalCashCents: number;
      totalCardsCents: number;
      totalCashEntryCents: number;
      totalReductionZCents: number;
      cashDifferenceCents: number;
      totalCmvCents: number;
      totalDivCents: number;
      totalExpensesCents: number;
      cmvPct: number;
      divPct: number;
      dailyAverageCents: number;
      salesExpectationCents: number;
      finalBalanceCents: number;
      paymentsByMethod: Array<{
        paymentMethodId: string;
        method: string;
        type: string;
        amountCents: number;
        amountBrl: number;
        percentage: number;
      }>;
      days: Array<{
        date: string;
        day: number;
        weekdayLabel: string;
        initialBalanceCents: number;
        hasInitialOverride: boolean;
        payments: Record<string, number>; // paymentMethodId -> cents
        totalCashCents: number;
        totalCardsCents: number;
        totalSalesCents: number;
        cashEntryCents: number;
        reductionZCents: number;
        cashDifferenceCents: number;
        totalCmvCents: number;
        totalDivCents: number;
        totalExpensesCents: number;
        finalBalanceCents: number;
        notes: string;
        updatedByName: string | null;
      }>;
    }> = [];

    for (let m = 1; m <= 12; m++) {
      const monthCode = String(m).padStart(2, '0');
      const daysInMonth = getDaysInMonth(year, m);
      const monthInitialBalanceCents = runningBalanceCents;

      let mSales = 0;
      let mCash = 0;
      let mCashEntry = 0;
      let mRedZ = 0;
      let mCmv = 0;
      let mDiv = 0;
      let activeSalesDays = 0;
      const methodTotals = new Map<string, number>();
      for (const pm of paymentMethods) methodTotals.set(pm.id, 0);

      const dayRows: (typeof monthsData)[number]['days'] = [];

      for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${year}-${monthCode}-${String(d).padStart(2, '0')}`;
        const dc = closingByDate.get(dateStr);
        const dcPayMap = dc ? paymentsByClosingId.get(dc.id) : undefined;
        const dayExps = expensesByDate.get(dateStr) || [];

        const hasOverride =
          dc?.initialBalanceOverrideCents !== null &&
          dc?.initialBalanceOverrideCents !== undefined;
        const dayInitCents = hasOverride
          ? Number(dc!.initialBalanceOverrideCents)
          : runningBalanceCents;

        const paymentsObj: Record<string, number> = {};
        let daySalesCents = 0;
        let dayCashCents = 0;

        for (const pm of paymentMethods) {
          const valCents = dcPayMap?.get(pm.id) ?? 0;
          if (valCents !== 0) {
            paymentsObj[pm.id] = valCents;
          }
          daySalesCents += valCents;
          methodTotals.set(pm.id, (methodTotals.get(pm.id) || 0) + valCents);
          if (cashMethod && pm.id === cashMethod.id) {
            dayCashCents += valCents;
          }
        }

        if (daySalesCents > 0) activeSalesDays += 1;

        const dayCardsCents = daySalesCents - dayCashCents;
        const cashEntryCents = Number(dc?.cashEntryCents ?? 0);
        const reductionZCents = Number(dc?.reductionZCents ?? 0);
        const cashDifferenceCents = daySalesCents - reductionZCents;

        let dayCmvCents = 0;
        let dayDivCents = 0;
        for (const ex of dayExps) {
          const c = Number(ex.amountCents);
          if (ex.category === 'CMV') dayCmvCents += c;
          else dayDivCents += c;
        }
        const dayExpensesCents = dayCmvCents + dayDivCents;

        // Fórmula exata da PLANILHA DE FECHAMENTO 2026.ods:
        // Saldo Final = Saldo Inicial + Dinheiro + Entrada - Total Despesas
        const dayFinalCents =
          dayInitCents + dayCashCents + cashEntryCents - dayExpensesCents;

        runningBalanceCents = dayFinalCents;

        mSales += daySalesCents;
        mCash += dayCashCents;
        mCashEntry += cashEntryCents;
        mRedZ += reductionZCents;
        mCmv += dayCmvCents;
        mDiv += dayDivCents;

        const dtObj = new Date(`${dateStr}T12:00:00Z`);
        const weekdayLabel = dtObj.toLocaleDateString('pt-BR', {
          weekday: 'short',
          timeZone: 'UTC',
        });

        dayRows.push({
          date: dateStr,
          day: d,
          weekdayLabel,
          initialBalanceCents: dayInitCents,
          hasInitialOverride: hasOverride,
          payments: paymentsObj,
          totalCashCents: dayCashCents,
          totalCardsCents: dayCardsCents,
          totalSalesCents: daySalesCents,
          cashEntryCents,
          reductionZCents,
          cashDifferenceCents,
          totalCmvCents: dayCmvCents,
          totalDivCents: dayDivCents,
          totalExpensesCents: dayExpensesCents,
          finalBalanceCents: dayFinalCents,
          notes: dc?.notes || '',
          updatedByName: dc?.updatedByName || null,
        });
      }

      const mCards = mSales - mCash;
      const mExpenses = mCmv + mDiv;
      const cmvPct = mSales > 0 ? mCmv / mSales : 0;
      const divPct = mSales > 0 ? mDiv / mSales : 0;

      // Média diária dos dias operados (ou 30/31 se mês fechado) e expectativa proporcional ao mês
      const divisorDays = activeSalesDays > 0 ? activeSalesDays : daysInMonth;
      const dailyAverageExact = mSales > 0 ? mSales / divisorDays : 0;
      const dailyAverageCents = Math.round(dailyAverageExact);
      const salesExpectationCents = Math.round(dailyAverageExact * daysInMonth);

      monthsData.push({
        month: m,
        monthCode,
        monthName: MONTH_NAMES[m - 1],
        daysInMonth,
        activeSalesDays,
        initialBalanceCents: monthInitialBalanceCents,
        totalSalesCents: mSales,
        totalCashCents: mCash,
        totalCardsCents: mCards,
        totalCashEntryCents: mCashEntry,
        totalReductionZCents: mRedZ,
        cashDifferenceCents: mSales - mRedZ,
        totalCmvCents: mCmv,
        totalDivCents: mDiv,
        totalExpensesCents: mExpenses,
        cmvPct,
        divPct,
        dailyAverageCents,
        salesExpectationCents,
        finalBalanceCents: runningBalanceCents,
        paymentsByMethod: paymentMethods.map((pm) => {
          const amt = methodTotals.get(pm.id) || 0;
          return {
            paymentMethodId: pm.id,
            method: pm.name,
            type: pm.type,
            amountCents: amt,
            amountBrl: centsToBrlNumber(amt),
            percentage: mSales > 0 ? amt / mSales : 0,
          };
        }),
        days: dayRows,
      });
    }

    const totalSalesCents = monthsData.reduce(
      (s, m) => s + m.totalSalesCents,
      0,
    );
    const totalCashCents = monthsData.reduce((s, m) => s + m.totalCashCents, 0);
    const totalCardsCents = totalSalesCents - totalCashCents;
    const totalCmvCents = monthsData.reduce((s, m) => s + m.totalCmvCents, 0);
    const totalDivCents = monthsData.reduce((s, m) => s + m.totalDivCents, 0);
    const totalExpensesCents = totalCmvCents + totalDivCents;

    // Exatamente a fórmula AVERAGE([.I7:.I12]) / AVERAGE([.I13:.I18]) / AVERAGE([.I7:.I18]) da aba Resumo_Anual!
    const h1Active = monthsData
      .slice(0, 6)
      .filter((m) => m.totalSalesCents > 0);
    const h2Active = monthsData
      .slice(6, 12)
      .filter((m) => m.totalSalesCents > 0);
    const allActive = monthsData.filter((m) => m.totalSalesCents > 0);

    const avgCmvH1 =
      h1Active.length > 0
        ? h1Active.reduce((s, m) => s + m.cmvPct, 0) / h1Active.length
        : 0;
    const avgCmvH2 =
      h2Active.length > 0
        ? h2Active.reduce((s, m) => s + m.cmvPct, 0) / h2Active.length
        : 0;
    const avgCmvAnnual =
      allActive.length > 0
        ? allActive.reduce((s, m) => s + m.cmvPct, 0) / allActive.length
        : 0;

    return {
      companyName: settings?.companyName || 'Minha Empresa',
      year,
      yearInitialBalanceCents,
      yearEndBalanceCents: runningBalanceCents,
      paymentMethods,
      totalSalesCents,
      totalCashCents,
      totalCardsCents,
      totalExpensesCents,
      totalCmvCents,
      totalDivCents,
      cashPct: totalSalesCents > 0 ? totalCashCents / totalSalesCents : 0,
      cardsPct: totalSalesCents > 0 ? totalCardsCents / totalSalesCents : 0,
      expensesPct:
        totalSalesCents > 0 ? totalExpensesCents / totalSalesCents : 0,
      cmvPct: totalSalesCents > 0 ? totalCmvCents / totalSalesCents : 0,
      divPct: totalSalesCents > 0 ? totalDivCents / totalSalesCents : 0,
      avgCmvH1,
      avgCmvH2,
      avgCmvAnnual,
      months: monthsData,
    };
  }

  async getSpreadsheetMonth(ds: DataSource, year: number, month: number) {
    if (month < 1 || month > 12) {
      throw new BadRequestException('Mês inválido (use 1 a 12).');
    }
    const annual = await this.computeAnnualData(ds, year);
    const monthData = annual.months[month - 1];
    const monthExpenses = await ds.getRepository(ExpenseEntity).find({
      where: { year, month },
      order: { day: 'ASC', createdAt: 'ASC' },
    });

    return {
      companyName: annual.companyName,
      year,
      paymentMethods: annual.paymentMethods,
      month: monthData,
      expenses: monthExpenses.map((e) => ({
        id: e.id,
        date: e.date,
        day: e.day,
        supplier: e.supplier,
        invoiceNumber: e.invoiceNumber,
        invoiceDate: e.invoiceDate,
        category: e.category,
        amountCents: Number(e.amountCents),
        amountBrl: centsToBrlNumber(e.amountCents),
        createdByName: e.createdByName,
      })),
    };
  }

  /**
   * Salva uma única célula da grade estilo planilha instantaneamente (auto-save).
   */
  async upsertSpreadsheetCell(
    ds: DataSource,
    actor: { email: string; name: string; role: string },
    dto: UpsertSpreadsheetCellDto,
  ) {
    const { year, month, day } = parseIsoDateParts(dto.date);
    const dcRepo = ds.getRepository(DailyClosingEntity);
    const payRepo = ds.getRepository(DailyClosingPaymentEntity);

    let dc = await dcRepo.findOne({ where: { date: dto.date } });
    if (!dc) {
      dc = await dcRepo.save(
        dcRepo.create({
          date: dto.date,
          year,
          month,
          day,
          cashEntryCents: '0',
          reductionZCents: '0',
          notes: '',
          updatedByName: actor.name,
        }),
      );
    } else {
      dc.updatedByName = actor.name;
    }

    if (dto.fieldType === 'PAYMENT') {
      if (!dto.paymentMethodId) {
        throw new BadRequestException('Informe a forma de pagamento.');
      }
      const pm = await ds
        .getRepository(PaymentMethodEntity)
        .findOne({ where: { id: dto.paymentMethodId } });
      if (!pm) {
        throw new NotFoundException('Forma de pagamento não encontrada.');
      }

      const newCents = parseMoneyToCents(dto.value);
      if (newCents < 0) {
        throw new BadRequestException('O valor não pode ser negativo.');
      }

      const prevRow = await payRepo.findOne({
        where: { dailyClosingId: dc.id, paymentMethodId: pm.id },
      });
      const prevCents = Number(prevRow?.amountCents || 0);

      if (newCents === 0) {
        if (prevRow) {
          await payRepo.delete({
            dailyClosingId: dc.id,
            paymentMethodId: pm.id,
          });
        }
      } else {
        await payRepo.save({
          dailyClosingId: dc.id,
          paymentMethodId: pm.id,
          amountCents: String(newCents),
        });
      }
      await dcRepo.save(dc);

      if (prevCents !== newCents) {
        await ds.getRepository(StoreAuditLogEntity).save(
          ds.getRepository(StoreAuditLogEntity).create({
            userIdentifier: actor.email,
            userName: actor.name,
            userRole: actor.role,
            action: 'CASH_CLOSING',
            entity: `Caixa ${dto.date} (${pm.name})`,
            entityId: dc.id,
            details: `Lançamento em ${dto.date} — ${pm.name}: ${formatCentsBrl(newCents)}`,
            previousValue: prevCents > 0 ? formatCentsBrl(prevCents) : 'R$ 0,00',
            newValue: formatCentsBrl(newCents),
          }),
        );
      }
    } else if (dto.fieldType === 'CASH_ENTRY') {
      const prevCents = Number(dc.cashEntryCents || 0);
      const newCents = parseMoneyToCents(dto.value);
      dc.cashEntryCents = String(newCents);
      await dcRepo.save(dc);

      if (prevCents !== newCents) {
        await ds.getRepository(StoreAuditLogEntity).save(
          ds.getRepository(StoreAuditLogEntity).create({
            userIdentifier: actor.email,
            userName: actor.name,
            userRole: actor.role,
            action: 'CASH_CLOSING',
            entity: `Caixa ${dto.date} (Entrada)`,
            entityId: dc.id,
            details: `Entrada/Suprimento em ${dto.date}: ${formatCentsBrl(newCents)}`,
            previousValue: formatCentsBrl(prevCents),
            newValue: formatCentsBrl(newCents),
          }),
        );
      }
    } else if (dto.fieldType === 'REDUCTION_Z') {
      const prevCents = Number(dc.reductionZCents || 0);
      const newCents = parseMoneyToCents(dto.value);
      dc.reductionZCents = String(newCents);
      await dcRepo.save(dc);

      if (prevCents !== newCents) {
        await ds.getRepository(StoreAuditLogEntity).save(
          ds.getRepository(StoreAuditLogEntity).create({
            userIdentifier: actor.email,
            userName: actor.name,
            userRole: actor.role,
            action: 'CASH_CLOSING',
            entity: `Caixa ${dto.date} (Redução Z)`,
            entityId: dc.id,
            details: `Redução Z em ${dto.date}: ${formatCentsBrl(newCents)}`,
            previousValue: formatCentsBrl(prevCents),
            newValue: formatCentsBrl(newCents),
          }),
        );
      }
    } else if (dto.fieldType === 'NOTES') {
      dc.notes = String(dto.value ?? '').slice(0, 1000);
      await dcRepo.save(dc);
    } else if (dto.fieldType === 'INITIAL_BALANCE_OVERRIDE') {
      if (dto.value === null || dto.value === '') {
        dc.initialBalanceOverrideCents = null;
      } else {
        dc.initialBalanceOverrideCents = String(parseMoneyToCents(dto.value));
      }
      await dcRepo.save(dc);
    }

    return this.getSpreadsheetMonth(ds, year, month);
  }

  async syncBatchCells(
    ds: DataSource,
    actor: { email: string; name: string; role: string },
    dto: BatchSpreadsheetSyncDto,
  ) {
    let lastYear = new Date().getFullYear();
    let lastMonth = new Date().getMonth() + 1;
    for (const item of dto.changes) {
      const parsed = parseIsoDateParts(item.date);
      lastYear = parsed.year;
      lastMonth = parsed.month;
      await this.upsertSpreadsheetCell(ds, actor, item);
    }
    return this.getSpreadsheetMonth(ds, lastYear, lastMonth);
  }

  // =========================================================================
  // COMPRAS E DESPESAS (CMV / DIV) COM DUPLA CONFIRMAÇÃO E AUDITORIA ANTIFRAUDE
  // =========================================================================
  async listExpenses(ds: DataSource, year: number, month?: number) {
    const where: Record<string, any> = { year };
    if (month && month >= 1 && month <= 12) where.month = month;

    const list = await ds
      .getRepository(ExpenseEntity)
      .find({ where, order: { date: 'ASC', createdAt: 'ASC' } });

    return list.map((e) => ({
      id: e.id,
      date: e.date,
      year: e.year,
      month: e.month,
      day: e.day,
      supplier: e.supplier,
      invoiceNumber: e.invoiceNumber,
      invoiceDate: e.invoiceDate,
      category: e.category,
      amountCents: Number(e.amountCents),
      amountBrl: centsToBrlNumber(e.amountCents),
      createdByName: e.createdByName,
    }));
  }

  async createExpense(
    ds: DataSource,
    actor: { email: string; name: string; role: string },
    dto: CreateExpenseDto,
  ) {
    const { year, month, day } = parseIsoDateParts(dto.date);
    const amountCents = parseMoneyToCents(dto.amountInput);
    if (amountCents <= 0) {
      throw new BadRequestException(
        'O valor da despesa deve ser maior que zero.',
      );
    }

    const repo = ds.getRepository(ExpenseEntity);
    const created = await repo.save(
      repo.create({
        date: dto.date,
        year,
        month,
        day,
        supplier: dto.supplier.trim(),
        invoiceNumber: (dto.invoiceNumber || '').trim(),
        invoiceDate: (dto.invoiceDate || '').trim(),
        category: dto.category,
        amountCents: String(amountCents),
        createdByName: actor.name,
      }),
    );

    await ds.getRepository(StoreAuditLogEntity).save(
      ds.getRepository(StoreAuditLogEntity).create({
        userIdentifier: actor.email,
        userName: actor.name,
        userRole: actor.role,
        action: 'CREATE',
        entity: 'Despesa / Compra',
        entityId: created.id,
        details: `Despesa lançada em ${created.date}: ${created.supplier} — ${formatCentsBrl(amountCents)} [${created.category}]`,
        justification: 'Inclusão de despesa/compra no caixa',
        newValue: `${formatCentsBrl(amountCents)} [${created.category}] - ${created.supplier}`,
      }),
    );

    return {
      id: created.id,
      date: created.date,
      day: created.day,
      supplier: created.supplier,
      invoiceNumber: created.invoiceNumber,
      invoiceDate: created.invoiceDate,
      category: created.category,
      amountCents,
      amountBrl: centsToBrlNumber(amountCents),
    };
  }

  async updateExpense(
    ds: DataSource,
    actor: { email: string; name: string; role: string },
    id: string,
    dto: UpdateExpenseDto,
  ) {
    const repo = ds.getRepository(ExpenseEntity);
    const existing = await repo.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Despesa não encontrada.');
    }

    const oldSnapshot = `${formatCentsBrl(existing.amountCents)} [${existing.category}] - ${existing.supplier} (Data ${existing.date}${existing.invoiceNumber ? `, NF ${existing.invoiceNumber}` : ''})`;

    if (dto.date) {
      const { year, month, day } = parseIsoDateParts(dto.date);
      existing.date = dto.date;
      existing.year = year;
      existing.month = month;
      existing.day = day;
    }
    if (dto.supplier !== undefined) existing.supplier = dto.supplier.trim();
    if (dto.invoiceNumber !== undefined)
      existing.invoiceNumber = dto.invoiceNumber.trim();
    if (dto.invoiceDate !== undefined)
      existing.invoiceDate = dto.invoiceDate.trim();
    if (dto.category !== undefined) existing.category = dto.category;
    if (dto.amountInput !== undefined) {
      const newCents = parseMoneyToCents(dto.amountInput);
      if (newCents <= 0) {
        throw new BadRequestException(
          'O valor da despesa deve ser maior que zero.',
        );
      }
      existing.amountCents = String(newCents);
    }

    const saved = await repo.save(existing);
    const newSnapshot = `${formatCentsBrl(saved.amountCents)} [${saved.category}] - ${saved.supplier} (Data ${saved.date}${saved.invoiceNumber ? `, NF ${saved.invoiceNumber}` : ''})`;

    await ds.getRepository(StoreAuditLogEntity).save(
      ds.getRepository(StoreAuditLogEntity).create({
        userIdentifier: actor.email,
        userName: actor.name,
        userRole: actor.role,
        action: 'UPDATE',
        entity: 'Despesa / Compra',
        entityId: saved.id,
        details: `Alteração de despesa: ${saved.supplier}`,
        justification: dto.justification.trim(),
        previousValue: oldSnapshot,
        newValue: newSnapshot,
      }),
    );

    return {
      id: saved.id,
      date: saved.date,
      day: saved.day,
      supplier: saved.supplier,
      invoiceNumber: saved.invoiceNumber,
      invoiceDate: saved.invoiceDate,
      category: saved.category,
      amountCents: Number(saved.amountCents),
      amountBrl: centsToBrlNumber(saved.amountCents),
    };
  }

  async deleteExpense(
    ds: DataSource,
    actor: { email: string; name: string; role: string },
    id: string,
    dto: DeleteExpenseDto,
  ) {
    const repo = ds.getRepository(ExpenseEntity);
    const existing = await repo.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Despesa não encontrada.');
    }

    const oldSnapshot = `${formatCentsBrl(existing.amountCents)} [${existing.category}] - ${existing.supplier} (Data ${existing.date}${existing.invoiceNumber ? `, NF ${existing.invoiceNumber}` : ''})`;

    await repo.remove(existing);

    await ds.getRepository(StoreAuditLogEntity).save(
      ds.getRepository(StoreAuditLogEntity).create({
        userIdentifier: actor.email,
        userName: actor.name,
        userRole: actor.role,
        action: 'DELETE',
        entity: 'Despesa / Compra',
        entityId: id,
        details: `Exclusão de despesa: ${existing.supplier} no valor de ${formatCentsBrl(existing.amountCents)}`,
        justification: dto.justification.trim(),
        previousValue: oldSnapshot,
        newValue: 'EXCLUÍDO',
      }),
    );

    return { deletedId: id };
  }

  // =========================================================================
  // DASHBOARD ANUAL, RELATÓRIOS E LOGS DE AUDITORIA
  // =========================================================================
  async getDashboardAndReports(ds: DataSource, year: number) {
    const annual = await this.computeAnnualData(ds, year);
    return {
      company: {
        name: annual.companyName,
        year: annual.year,
        initialBalanceCents: annual.yearInitialBalanceCents,
        initialBalanceBrl: centsToBrlNumber(annual.yearInitialBalanceCents),
      },
      summary: {
        totalSalesCents: annual.totalSalesCents,
        totalSalesBrl: centsToBrlNumber(annual.totalSalesCents),
        totalCashCents: annual.totalCashCents,
        totalCashBrl: centsToBrlNumber(annual.totalCashCents),
        totalCardsCents: annual.totalCardsCents,
        totalCardsBrl: centsToBrlNumber(annual.totalCardsCents),
        totalExpensesCents: annual.totalExpensesCents,
        totalExpensesBrl: centsToBrlNumber(annual.totalExpensesCents),
        totalCmvCents: annual.totalCmvCents,
        totalCmvBrl: centsToBrlNumber(annual.totalCmvCents),
        totalDivCents: annual.totalDivCents,
        totalDivBrl: centsToBrlNumber(annual.totalDivCents),
        yearEndBalanceCents: annual.yearEndBalanceCents,
        yearEndBalanceBrl: centsToBrlNumber(annual.yearEndBalanceCents),
        cashPct: annual.cashPct,
        cardsPct: annual.cardsPct,
        expensesPct: annual.expensesPct,
        cmvPct: annual.cmvPct,
        divPct: annual.divPct,
        avgCmvH1: annual.avgCmvH1,
        avgCmvH2: annual.avgCmvH2,
        avgCmvAnnual: annual.avgCmvAnnual,
      },
      monthlyReports: annual.months.map((m) => ({
        month: m.monthCode,
        monthNumber: m.month,
        monthName: m.monthName,
        activeSalesDays: m.activeSalesDays,
        initialBalanceCents: m.initialBalanceCents,
        initialBalanceBrl: centsToBrlNumber(m.initialBalanceCents),
        totalSalesCents: m.totalSalesCents,
        totalSalesBrl: centsToBrlNumber(m.totalSalesCents),
        totalCashCents: m.totalCashCents,
        totalCashBrl: centsToBrlNumber(m.totalCashCents),
        totalCardsCents: m.totalCardsCents,
        totalCardsBrl: centsToBrlNumber(m.totalCardsCents),
        totalCashEntryCents: m.totalCashEntryCents,
        totalCashEntryBrl: centsToBrlNumber(m.totalCashEntryCents),
        totalReductionZCents: m.totalReductionZCents,
        totalReductionZBrl: centsToBrlNumber(m.totalReductionZCents),
        cashDifferenceCents: m.cashDifferenceCents,
        cashDifferenceBrl: centsToBrlNumber(m.cashDifferenceCents),
        totalExpensesCents: m.totalExpensesCents,
        totalExpensesBrl: centsToBrlNumber(m.totalExpensesCents),
        totalCmvCents: m.totalCmvCents,
        totalCmvBrl: centsToBrlNumber(m.totalCmvCents),
        totalDivCents: m.totalDivCents,
        totalDivBrl: centsToBrlNumber(m.totalDivCents),
        cmvPct: m.cmvPct,
        divPct: m.divPct,
        dailyAverageCents: m.dailyAverageCents,
        dailyAverageBrl: centsToBrlNumber(m.dailyAverageCents),
        salesExpectationCents: m.salesExpectationCents,
        salesExpectationBrl: centsToBrlNumber(m.salesExpectationCents),
        finalBalanceCents: m.finalBalanceCents,
        finalBalanceBrl: centsToBrlNumber(m.finalBalanceCents),
        payments: m.paymentsByMethod,
      })),
    };
  }

  async listAuditLogs(ds: DataSource, limit = 300) {
    return ds.getRepository(StoreAuditLogEntity).find({
      order: { createdAt: 'DESC' },
      take: Math.min(limit, 1000),
    });
  }
}
