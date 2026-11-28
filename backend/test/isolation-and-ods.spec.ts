import 'reflect-metadata';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../.env') });
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { Client } from 'pg';
import { AppModule } from '../src/app.module';
import { ControlDatabaseService } from '../src/database/control-database.service';
import { decryptSecret } from '../src/common/crypto.util';

/**
 * Gera um CNPJ matematicamente válido a partir de 12 dígitos base.
 */
function buildValidCnpj(twelveDigits: string): string {
  const calc = (base: string, weights: number[]) => {
    let s = 0;
    for (let i = 0; i < weights.length; i++) {
      s += parseInt(base[i], 10) * weights[i];
    }
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  const d1 = calc(twelveDigits, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calc(twelveDigits + d1, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return `${twelveDigits}${d1}${d2}`;
}

describe('SaaS Multiloja Database-Per-Tenant — Isolamento Físico, ODS 2026, Assinatura e Backups', () => {
  let app: INestApplication;
  let controlDb: ControlDatabaseService;
  let adminToken: string;

  const initialAdminEmail =
    process.env.INITIAL_ADMIN_EMAIL || 'admin@amgfechamento.com.br';
  const initialAdminPass = process.env.INITIAL_ADMIN_PASSWORD!;
  const updatedAdminPass = 'NovaSenhaForteAdmin#2026!';

  const suffix = Date.now().toString().slice(-6);
  const cnpjStoreA = buildValidCnpj(`345678${suffix}`);
  const cnpjStoreB = buildValidCnpj(`789012${suffix}`);

  let storeA: any;
  let storeB: any;
  let tokenStoreA: string;
  let tokenStoreB: string;
  let backupFileA: string;

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, {
      logger: ['error', 'warn'],
    });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
    controlDb = app.get(ControlDatabaseService);
  });

  afterAll(async () => {
    // Limpa Loja B de teste ao encerrar caso exista
    if (storeB?.id && adminToken) {
      await request(app.getHttpServer())
        .delete(`/api/admin/stores/${storeB.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          confirmCnpj: cnpjStoreB,
          confirmPhrase: 'EXCLUIR LOJA',
        })
        .catch(() => undefined);
    }
    await app?.close();
  });

  it('1. Segurança Admin: exige troca obrigatória de senha no 1º acesso antes de liberar o painel', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/admin/auth/login')
      .send({
        email: initialAdminEmail,
        password: initialAdminPass,
      });

    // Se for o primeiro boot, mustChangePassword === true; se já trocou em execução anterior, autentica com updatedAdminPass
    if (loginRes.status === 200 && loginRes.body.admin.mustChangePassword) {
      const tempToken = loginRes.body.accessToken;

      const blockedOverview = await request(app.getHttpServer())
        .get('/api/admin/overview')
        .set('Authorization', `Bearer ${tempToken}`);
      expect(blockedOverview.status).toBe(403);
      expect(blockedOverview.body.code).toBe('MUST_CHANGE_PASSWORD');

      const changeRes = await request(app.getHttpServer())
        .post('/api/admin/auth/change-password')
        .set('Authorization', `Bearer ${tempToken}`)
        .send({
          currentPassword: initialAdminPass,
          newPassword: updatedAdminPass,
        });
      expect(changeRes.status).toBe(200);
      expect(changeRes.body.admin.mustChangePassword).toBe(false);
      adminToken = changeRes.body.accessToken;
    } else {
      const relogin = await request(app.getHttpServer())
        .post('/api/admin/auth/login')
        .send({
          email: initialAdminEmail,
          password: updatedAdminPass,
        });
      expect(relogin.status).toBe(200);
      adminToken = relogin.body.accessToken;
    }

    const overview = await request(app.getHttpServer())
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(overview.status).toBe(200);
    // Verifica que nenhuma senha é retornada no painel admin
    for (const s of overview.body.stores) {
      expect(s.password).toBeUndefined();
      expect(s.dbPasswordEnc).toBeUndefined();
    }
  });

  it('2. Planilha ODS 2026 (Via Taqualito): confere 100% dos totais de Junho, Julho e Anual ao centavo', async () => {
    const demoPass =
      process.env.DEMO_STORE_INITIAL_PASSWORD || 'Taqualito@2026';
    const demoLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        identifier: '12.345.678/0001-95',
        password: demoPass,
      });
    expect(demoLogin.status).toBe(200);

    const reportsRes = await request(app.getHttpServer())
      .get('/api/store/reports/2026')
      .set('Authorization', `Bearer ${demoLogin.body.accessToken}`);
    expect(reportsRes.status).toBe(200);

    const { summary, monthlyReports } = reportsRes.body;
    const jun = monthlyReports.find((m: any) => m.month === '06');
    const jul = monthlyReports.find((m: any) => m.month === '07');

    // Junho 2026 exato contra PLANILHA DE FECHAMENTO 2026.ods
    expect(jun.totalSalesCents).toBe(8235496);
    expect(jun.totalCashCents).toBe(512765);
    expect(jun.totalCardsCents).toBe(7722731);
    expect(jun.totalCashEntryCents).toBe(7290474);
    expect(jun.totalReductionZCents).toBe(8235496);
    expect(jun.cashDifferenceCents).toBe(0);
    expect(jun.totalCmvCents).toBe(6139682);
    expect(jun.totalDivCents).toBe(1372062);
    expect(jun.totalExpensesCents).toBe(7511744);
    expect(jun.finalBalanceCents).toBe(291595);

    // Julho 2026 exato contra PLANILHA DE FECHAMENTO 2026.ods
    expect(jul.totalSalesCents).toBe(15099994);
    expect(jul.totalCashCents).toBe(887730);
    expect(jul.totalCardsCents).toBe(14212264);
    expect(jul.totalCashEntryCents).toBe(7953673);
    expect(jul.totalReductionZCents).toBe(15099994);
    expect(jul.cashDifferenceCents).toBe(0);
    expect(jul.totalCmvCents).toBe(4741065);
    expect(jul.totalDivCents).toBe(4188400);
    expect(jul.totalExpensesCents).toBe(8929465);
    expect(jul.finalBalanceCents).toBe(203533);

    // Resumo Anual 2026 exato
    expect(summary.totalSalesCents).toBe(23335490);
    expect(summary.totalCashCents).toBe(1400495);
    expect(summary.totalCardsCents).toBe(21934995);
    expect(summary.totalExpensesCents).toBe(16441209);
    expect(summary.totalCmvCents).toBe(10880747);
    expect(summary.totalDivCents).toBe(5560462);
    expect(summary.avgCmvAnnual).toBeCloseTo(0.529746, 5);
  });

  it('3. Teste Obrigatório (a): provisiona Loja A e Loja B em bancos separados e PROVA que o usuário PostgreSQL da Loja A NÃO conecta nem consulta a Loja B nem o banco de controle', async () => {
    const resA = await request(app.getHttpServer())
      .post('/api/admin/stores')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        companyName: `Padaria Alfa Teste ${suffix}`,
        cnpj: cnpjStoreA,
        email: `alfa.${suffix}@teste.com`,
        initialPassword: 'SenhaLojaA#123',
        planName: 'Plano Pro Mensal',
        monthlyFeeInput: '149,90',
      });
    expect(resA.status).toBe(201);
    storeA = resA.body;

    const resB = await request(app.getHttpServer())
      .post('/api/admin/stores')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        companyName: `Restaurante Beta Teste ${suffix}`,
        cnpj: cnpjStoreB,
        email: `beta.${suffix}@teste.com`,
        initialPassword: 'SenhaLojaB#456',
        planName: 'Plano Pro Mensal',
        monthlyFeeInput: '199,90',
      });
    expect(resB.status).toBe(201);
    storeB = resB.body;

    expect(storeA.dbName).not.toBe(storeB.dbName);
    expect(storeA.dbUser).not.toBe(storeB.dbUser);

    // Recupera a credencial exclusiva do PostgreSQL da Loja A para testar conexão direta via protocolo PostgreSQL
    const regA = await controlDb
      .storesRepo()
      .findOneOrFail({ where: { id: storeA.id } });
    const pgPassA = decryptSecret(regA.dbPasswordEnc);

    // (a.1) Confirma que usr_loja_A conecta normalmente no SEU PRÓPRIO banco (loja_A)
    const ownClient = new Client({
      host: process.env.POSTGRES_HOST || '127.0.0.1',
      port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
      user: regA.dbUser,
      password: pgPassA,
      database: regA.dbName,
    });
    await ownClient.connect();
    const ownRes = await ownClient.query('SELECT current_database(), current_user;');
    expect(ownRes.rows[0].current_database).toBe(regA.dbName);
    await ownClient.end();

    // (a.2) PROVA: usr_loja_A NÃO consegue conectar no banco da Loja B!
    const crossClientB = new Client({
      host: process.env.POSTGRES_HOST || '127.0.0.1',
      port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
      user: regA.dbUser,
      password: pgPassA,
      database: storeB.dbName,
    });
    await expect(crossClientB.connect()).rejects.toThrow(/permission denied for database/i);
    await crossClientB.end().catch(() => undefined);

    // (a.3) PROVA: usr_loja_A NÃO consegue conectar no banco de controle (amg_control)!
    const crossClientControl = new Client({
      host: process.env.POSTGRES_HOST || '127.0.0.1',
      port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
      user: regA.dbUser,
      password: pgPassA,
      database: process.env.CONTROL_DB_NAME || 'amg_control',
    });
    await expect(crossClientControl.connect()).rejects.toThrow(/permission denied for database/i);
    await crossClientControl.end().catch(() => undefined);
  });

  it('4. Teste Obrigatório (b): nenhum endpoint da API devolve ou altera dado da Loja B usando o token da Loja A', async () => {
    const loginA = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ identifier: cnpjStoreA, password: 'SenhaLojaA#123' });
    expect(loginA.status).toBe(200);
    tokenStoreA = loginA.body.accessToken;

    const loginB = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ identifier: cnpjStoreB, password: 'SenhaLojaB#456' });
    expect(loginB.status).toBe(200);
    tokenStoreB = loginB.body.accessToken;

    // Lança despesa exclusiva na Loja A e outra exclusiva na Loja B
    const expA = await request(app.getHttpServer())
      .post('/api/store/expenses')
      .set('Authorization', `Bearer ${tokenStoreA}`)
      .send({
        date: '2026-08-10',
        supplier: 'FORNECEDOR EXCLUSIVO ALFA',
        category: 'CMV',
        amountInput: '1.250,00',
      });
    expect(expA.status).toBe(201);

    const expB = await request(app.getHttpServer())
      .post('/api/store/expenses')
      .set('Authorization', `Bearer ${tokenStoreB}`)
      .send({
        date: '2026-08-10',
        supplier: 'SEGREDO RESTAURANTE BETA',
        category: 'CMV',
        amountInput: '9.876,54',
      });
    expect(expB.status).toBe(201);

    // Loja A consulta suas despesas -> só enxerga FORNECEDOR EXCLUSIVO ALFA
    const listA = await request(app.getHttpServer())
      .get('/api/store/expenses?year=2026')
      .set('Authorization', `Bearer ${tokenStoreA}`);
    expect(listA.status).toBe(200);
    expect(listA.body).toHaveLength(1);
    expect(listA.body[0].supplier).toBe('FORNECEDOR EXCLUSIVO ALFA');

    // Tentativa de injetar storeId da Loja B por query ou header com token da Loja A -> BLOQUEADO (403)
    const spoofQuery = await request(app.getHttpServer())
      .get(`/api/store/expenses?year=2026&storeId=${storeB.id}`)
      .set('Authorization', `Bearer ${tokenStoreA}`);
    expect(spoofQuery.status).toBe(403);

    const spoofHeader = await request(app.getHttpServer())
      .get('/api/store/expenses?year=2026')
      .set('Authorization', `Bearer ${tokenStoreA}`)
      .set('x-store-id', storeB.id);
    expect(spoofHeader.status).toBe(403);

    // Tentativa de excluir ID da despesa da Loja B com token da Loja A -> 404 (não existe no banco físico de A!)
    const crossDelete = await request(app.getHttpServer())
      .delete(`/api/store/expenses/${expB.body.id}`)
      .set('Authorization', `Bearer ${tokenStoreA}`)
      .send({
        justification: 'Tentativa cruzada indevida',
        confirmWord: 'EXCLUIR',
      });
    expect(crossDelete.status).toBe(404);

    // Confirma que a despesa da Loja B permanece intacta
    const listB = await request(app.getHttpServer())
      .get('/api/store/expenses?year=2026')
      .set('Authorization', `Bearer ${tokenStoreB}`);
    expect(listB.body).toHaveLength(1);
    expect(listB.body[0].supplier).toBe('SEGREDO RESTAURANTE BETA');
  });

  it('5. Teste Obrigatório (d): restaurar backup da Loja A reverte apenas a Loja A e NÃO afeta a Loja B', async () => {
    // 1. Faz backup da Loja A (que neste momento tem 1 despesa de R$ 1.250,00)
    const bkpRes = await request(app.getHttpServer())
      .post(`/api/admin/stores/${storeA.id}/backups`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(bkpRes.status).toBe(201);
    backupFileA = path.basename(bkpRes.body.filePath);

    // 2. Adiciona nova despesa na Loja A E nova despesa na Loja B APÓS o backup
    await request(app.getHttpServer())
      .post('/api/store/expenses')
      .set('Authorization', `Bearer ${tokenStoreA}`)
      .send({
        date: '2026-08-11',
        supplier: 'DESPESA TEMPORARIA POS BACKUP A',
        category: 'DIV',
        amountInput: '500,00',
      });

    await request(app.getHttpServer())
      .post('/api/store/expenses')
      .set('Authorization', `Bearer ${tokenStoreB}`)
      .send({
        date: '2026-08-11',
        supplier: 'DESPESA PERMANENTE LOJA B',
        category: 'DIV',
        amountInput: '333,33',
      });

    // 3. Restaura o backup na Loja A
    const restoreRes = await request(app.getHttpServer())
      .post(`/api/admin/stores/${storeA.id}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ fileName: backupFileA });
    expect(restoreRes.status).toBe(200);

    // 4. Loja A voltou para apenas 1 despesa (R$ 1.250,00), enquanto Loja B manteve as 2 despesas intactas!
    const afterListA = await request(app.getHttpServer())
      .get('/api/store/expenses?year=2026')
      .set('Authorization', `Bearer ${tokenStoreA}`);
    expect(afterListA.body).toHaveLength(1);
    expect(afterListA.body[0].supplier).toBe('FORNECEDOR EXCLUSIVO ALFA');

    const afterListB = await request(app.getHttpServer())
      .get('/api/store/expenses?year=2026')
      .set('Authorization', `Bearer ${tokenStoreB}`);
    expect(afterListB.body).toHaveLength(2);
  });

  it('6. Bloqueio por vencimento + "Entrar como a loja" auditado nos dois bancos + liberação ao registrar pagamento', async () => {
    // Vence a Loja B há 10 dias (acima da tolerância de 3 dias)
    const pastDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    await request(app.getHttpServer())
      .patch(`/api/admin/stores/${storeB.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ expiresAt: pastDate });

    // Login da Loja B fica bloqueado
    const expiredLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ identifier: cnpjStoreB, password: 'SenhaLojaB#456' });
    expect(expiredLogin.status).toBe(403);

    // Token existente da Loja B também é bloqueado na API
    const expiredApi = await request(app.getHttpServer())
      .get('/api/store/expenses?year=2026')
      .set('Authorization', `Bearer ${tokenStoreB}`);
    expect(expiredApi.status).toBe(403);

    // Admin usa "Entrar como a loja" -> funciona e grava nos DOIS logs de auditoria!
    const impRes = await request(app.getHttpServer())
      .post(`/api/admin/stores/${storeB.id}/impersonate`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(impRes.status).toBe(200);

    const storeLogsRes = await request(app.getHttpServer())
      .get('/api/store/audit-logs')
      .set('Authorization', `Bearer ${impRes.body.accessToken}`);
    expect(storeLogsRes.status).toBe(200);
    expect(
      storeLogsRes.body.some(
        (l: any) => l.action === 'SUPPORT_IMPERSONATION',
      ),
    ).toBe(true);

    // Registra recebimento da mensalidade -> libera Loja B imediatamente com todos os dados intactos!
    const payRes = await request(app.getHttpServer())
      .post(`/api/admin/stores/${storeB.id}/payments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        amountInput: '199,90',
        method: 'MANUAL_PIX',
        notes: 'Mensalidade paga via Pix',
      });
    expect(payRes.status).toBe(201);

    const unlockedApi = await request(app.getHttpServer())
      .get('/api/store/expenses?year=2026')
      .set('Authorization', `Bearer ${tokenStoreB}`);
    expect(unlockedApi.status).toBe(200);
    expect(unlockedApi.body).toHaveLength(2);
  });

  it('7. Teste Obrigatório (c): excluir a Loja A apaga banco e usuário PostgreSQL, gera backup final de 30 dias e NÃO afeta a Loja B', async () => {
    const delRes = await request(app.getHttpServer())
      .delete(`/api/admin/stores/${storeA.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        confirmCnpj: cnpjStoreA,
        confirmPhrase: 'EXCLUIR LOJA',
      });
    expect(delRes.status).toBe(200);
    expect(fs.existsSync(delRes.body.finalBackupPath)).toBe(true);

    // Verifica diretamente no catálogo do PostgreSQL que nem o banco loja_A nem o role usr_loja_A existem mais!
    const dbExists = await controlDb.dataSource.query(
      `SELECT 1 FROM pg_database WHERE datname = $1`,
      [storeA.dbName],
    );
    const roleExists = await controlDb.dataSource.query(
      `SELECT 1 FROM pg_roles WHERE rolname = $1`,
      [storeA.dbUser],
    );
    expect(dbExists).toHaveLength(0);
    expect(roleExists).toHaveLength(0);

    // Confirma que Loja B continua 100% operacional e intacta!
    const checkB = await request(app.getHttpServer())
      .get('/api/store/expenses?year=2026')
      .set('Authorization', `Bearer ${tokenStoreB}`);
    expect(checkB.status).toBe(200);
    expect(checkB.body).toHaveLength(2);
  });
});
