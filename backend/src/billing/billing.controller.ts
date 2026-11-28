import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common';
import { BillingService } from './billing.service';

@Controller('billing/webhooks')
export class BillingWebhookController {
  constructor(private readonly billingService: BillingService) {}

  @Post('asaas')
  @HttpCode(200)
  async asaasWebhook(
    @Headers('asaas-access-token') token: string | undefined,
    @Body() body: Record<string, any>,
  ) {
    return this.billingService.handleAsaasWebhook(token, body);
  }

  @Post('mercadopago')
  @HttpCode(200)
  async mercadoPagoWebhook(@Body() body: Record<string, any>) {
    return this.billingService.handleMercadoPagoWebhook(body);
  }
}
