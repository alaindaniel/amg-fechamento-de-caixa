import { Controller, Get } from '@nestjs/common';
import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { BackupModule } from './backup/backup.module';
import { BillingModule } from './billing/billing.module';
import { StoreModule } from './store/store.module';
import { AdminModule } from './admin/admin.module';
import { DemoSeedService } from './seed/demo-seed.service';

@Controller('health')
export class HealthController {
  @Get()
  check() {
    return {
      status: 'ok',
      service: 'amg-fechamento-backend',
      timestamp: new Date().toISOString(),
    };
  }
}

@Module({
  imports: [
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 180,
      },
    ]),
    DatabaseModule,
    AuthModule,
    BackupModule,
    BillingModule,
    StoreModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    DemoSeedService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
