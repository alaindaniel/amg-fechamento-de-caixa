import { Global, Module } from '@nestjs/common';
import { BillingService } from './billing.service';
import { BillingWebhookController } from './billing.controller';

@Global()
@Module({
  controllers: [BillingWebhookController],
  providers: [BillingService],
  exports: [BillingService],
})
export class BillingModule {}
