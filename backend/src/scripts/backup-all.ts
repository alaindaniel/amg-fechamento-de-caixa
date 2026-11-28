import 'reflect-metadata';
import * as dotenv from 'dotenv';
dotenv.config();

import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { BackupService } from '../backup/backup.service';

async function run() {
  process.env.SKIP_DEMO_SEED = 'true';
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const backup = app.get(BackupService);
    const result = await backup.runDailyBackupAndRetention();
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.storeFailures > 0 ? 1 : 0;
  } finally {
    await app.close();
  }
}

run();
