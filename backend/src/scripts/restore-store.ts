import 'reflect-metadata';
import * as dotenv from 'dotenv';
dotenv.config();

import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { BackupService } from '../backup/backup.service';

async function run() {
  const [storeId, backupFile] = process.argv.slice(2);
  if (!storeId || !backupFile) {
    console.error(
      'Uso: npm run restore:store -- <STORE_UUID> <CAMINHO_OU_NOME_DO_ARQUIVO.backup.json.gz>',
    );
    process.exit(1);
  }

  process.env.SKIP_DEMO_SEED = 'true';
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const backup = app.get(BackupService);
    const result = await backup.restoreSingleStoreFromBackup(
      storeId,
      backupFile,
    );
    console.log('Restauração concluída com sucesso:');
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await app.close();
  }
}

run();
