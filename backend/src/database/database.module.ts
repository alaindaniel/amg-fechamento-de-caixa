import { Global, Module, OnApplicationBootstrap, Logger } from '@nestjs/common';
import { ControlDatabaseService } from './control-database.service';
import { TenantConnectionManager } from './tenant-connection.manager';
import { TenantProvisionerService } from './tenant-provisioner.service';

@Global()
@Module({
  providers: [
    ControlDatabaseService,
    TenantConnectionManager,
    TenantProvisionerService,
  ],
  exports: [
    ControlDatabaseService,
    TenantConnectionManager,
    TenantProvisionerService,
  ],
})
export class DatabaseModule implements OnApplicationBootstrap {
  private readonly logger = new Logger(DatabaseModule.name);

  constructor(private readonly provisioner: TenantProvisionerService) {}

  async onApplicationBootstrap(): Promise<void> {
    const summary = await this.provisioner.runMigrationsAcrossAllStores();
    if (summary.totalStores > 0) {
      this.logger.log(
        `Migrações automáticas verificadas em ${summary.totalStores} loja(s): ${summary.succeeded} ok, ${summary.failed} falha(s).`,
      );
    }
  }
}
