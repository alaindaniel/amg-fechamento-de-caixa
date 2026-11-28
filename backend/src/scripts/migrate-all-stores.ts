import 'reflect-metadata';
import * as dotenv from 'dotenv';
dotenv.config();

import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { TenantProvisionerService } from '../database/tenant-provisioner.service';

async function run() {
  process.env.SKIP_DEMO_SEED = 'true';
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const provisioner = app.get(TenantProvisionerService);
    const summary = await provisioner.runMigrationsAcrossAllStores();
    console.log(JSON.stringify(summary, null, 2));
    process.exitCode = summary.failed > 0 ? 1 : 0;
  } finally {
    await app.close();
  }
}

run();
