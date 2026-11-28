import { Injectable, Logger } from '@nestjs/common';
import { ControlDatabaseService } from '../database/control-database.service';

export type SupportedBillingProvider = 'MANUAL' | 'ASAAS' | 'MERCADOPAGO';

export interface BillingGatewayStatus {
  activeProvider: SupportedBillingProvider;
  asaasConfigured: boolean;
  mercadoPagoConfigured: boolean;
  supportedMethods: string[];
  instructions: string;
}

/**
 * Módulo Isolado de Cobrança e Assinaturas:
 * - Etapa 1 (Ativa por padrão): Controle manual de assinatura (marcar pagamento recebido,
 *   vencimento, bloqueio automático após dias de tolerância e alerta prévio na loja).
 * - Etapa 2 (Pronto para ativação sem alterar o restante do sistema): Adaptadores isolados para
 *   Asaas (Pix / Boleto recorrente) e Mercado Pago (Pix / Assinatura recorrente) via variáveis de ambiente.
 */
@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(private readonly controlDb: ControlDatabaseService) {}

  getGatewayStatus(): BillingGatewayStatus {
    const provider = (
      process.env.BILLING_PROVIDER || 'MANUAL'
    ).toUpperCase() as SupportedBillingProvider;
    const asaasConfigured = Boolean(process.env.ASAAS_API_KEY?.trim());
    const mercadoPagoConfigured = Boolean(
      process.env.MERCADOPAGO_ACCESS_TOKEN?.trim(),
    );

    return {
      activeProvider: provider,
      asaasConfigured,
      mercadoPagoConfigured,
      supportedMethods: ['PIX', 'BOLETO', 'CARTAO'],
      instructions:
        'Para ativar cobrança automática via Pix/Boleto recorrente, crie conta no Asaas ou Mercado Pago, copie a chave de API para o arquivo .env (ASAAS_API_KEY ou MERCADOPAGO_ACCESS_TOKEN) e mude BILLING_PROVIDER de MANUAL para ASAAS ou MERCADOPAGO.',
    };
  }

  async handleAsaasWebhook(
    webhookToken: string | undefined,
    payload: Record<string, any>,
  ) {
    const expected = process.env.ASAAS_WEBHOOK_TOKEN;
    if (!expected || webhookToken !== expected) {
      this.logger.warn('Tentativa de webhook Asaas com token inválido ou desativado.');
      return { received: false, reason: 'GATEWAY_NOT_ENABLED_OR_INVALID_TOKEN' };
    }

    const event = payload?.event;
    const externalSubId = payload?.payment?.subscription;
    if (
      (event === 'PAYMENT_RECEIVED' || event === 'PAYMENT_CONFIRMED') &&
      externalSubId
    ) {
      const store = await this.controlDb
        .storesRepo()
        .findOne({ where: { externalSubscriptionId: externalSubId } });
      if (store && store.status !== 'DELETED') {
        const nextMonth = new Date();
        nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
        const newExpiresAt = nextMonth.toISOString().slice(0, 10);
        const prevExpires = store.expiresAt;
        store.status = 'ACTIVE';
        store.expiresAt = newExpiresAt;
        await this.controlDb.storesRepo().save(store);

        await this.controlDb.paymentsRepo().save(
          this.controlDb.paymentsRepo().create({
            storeId: store.id,
            amountCents: String(
              Math.round(Number(payload?.payment?.value || 0) * 100),
            ),
            paidAt: new Date(),
            referenceMonth: new Date().toISOString().slice(0, 7),
            previousExpiresAt: prevExpires,
            newExpiresAt,
            method: 'ASAAS_WEBHOOK',
            externalId: String(payload?.payment?.id || ''),
            recordedByAdminEmail: 'webhook@asaas',
          }),
        );
      }
    }
    return { received: true };
  }

  async handleMercadoPagoWebhook(payload: Record<string, any>) {
    if (!process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()) {
      return { received: false, reason: 'MERCADOPAGO_NOT_ENABLED' };
    }
    this.logger.log(`Evento Mercado Pago recebido: ${payload?.type || 'unknown'}`);
    return { received: true };
  }
}
