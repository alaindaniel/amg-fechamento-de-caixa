import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AdminAuthGuard } from '../auth/auth.guards';
import { BackupService } from '../backup/backup.service';
import { ControlDatabaseService } from '../database/control-database.service';
import { TenantProvisionerService } from '../database/tenant-provisioner.service';
import { AdminService } from './admin.service';
import {
  CreateStoreAdminDto,
  DeleteStoreAdminDto,
  RecordSubscriptionPaymentDto,
  ResetStorePasswordDto,
  RestoreStoreBackupDto,
  UpdateBillingPolicyDto,
  UpdateStoreAdminDto,
} from './admin.dto';

@Controller('admin')
@UseGuards(AdminAuthGuard)
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly backupService: BackupService,
    private readonly controlDb: ControlDatabaseService,
    private readonly provisioner: TenantProvisionerService,
  ) {}

  @Get('overview')
  async getOverview() {
    return this.adminService.getOverview();
  }

  @Post('stores')
  async createStore(@Req() req: any, @Body() dto: CreateStoreAdminDto) {
    return this.adminService.createStore(req.adminUser, dto, req.ip);
  }

  @Patch('stores/:id')
  async updateStore(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateStoreAdminDto,
  ) {
    return this.adminService.updateStore(req.adminUser, id, dto, req.ip);
  }

  @Post('stores/:id/reset-password')
  @HttpCode(200)
  async resetPassword(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: ResetStorePasswordDto,
  ) {
    return this.adminService.resetStorePassword(req.adminUser, id, dto, req.ip);
  }

  @Post('stores/:id/payments')
  async recordPayment(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: RecordSubscriptionPaymentDto,
  ) {
    return this.adminService.recordSubscriptionPayment(
      req.adminUser,
      id,
      dto,
      req.ip,
    );
  }

  @Post('stores/:id/impersonate')
  @HttpCode(200)
  async impersonate(@Req() req: any, @Param('id') id: string) {
    return this.adminService.impersonateStore(req.adminUser, id, req.ip);
  }

  @Delete('stores/:id')
  async deleteStore(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: DeleteStoreAdminDto,
  ) {
    return this.adminService.deleteStorePermanently(
      req.adminUser,
      id,
      dto,
      req.ip,
    );
  }

  @Put('billing-policy')
  async updateBillingPolicy(
    @Req() req: any,
    @Body() dto: UpdateBillingPolicyDto,
  ) {
    return this.adminService.updateBillingPolicy(req.adminUser, dto);
  }

  // Rotinas de Migração, Backup, Restauração Individual e Exportação
  @Post('migrations/run')
  @HttpCode(200)
  async runMigrations(@Req() req: any) {
    const res = await this.provisioner.runMigrationsAcrossAllStores();
    await this.controlDb.logAdminAction({
      adminId: req.adminUser.id,
      adminEmail: req.adminUser.email,
      action: 'RUN_ALL_STORE_MIGRATIONS',
      details: { succeeded: res.succeeded, failed: res.failed },
      ipAddress: req.ip,
    });
    return res;
  }

  @Post('backups/run-all')
  @HttpCode(200)
  async runDailyBackupsNow(@Req() req: any) {
    const res = await this.backupService.runDailyBackupAndRetention();
    await this.controlDb.logAdminAction({
      adminId: req.adminUser.id,
      adminEmail: req.adminUser.email,
      action: 'RUN_MANUAL_FULL_BACKUP',
      details: { storesBackedUp: res.storesBackedUp },
      ipAddress: req.ip,
    });
    return res;
  }

  @Get('stores/:id/backups')
  async listStoreBackups(@Param('id') id: string) {
    const store = await this.controlDb
      .storesRepo()
      .findOne({ where: { id } });
    if (!store) throw new NotFoundException('Loja não encontrada.');
    return {
      dbName: store.dbName,
      backups: this.backupService.listStoreBackups(store.dbName),
    };
  }

  @Post('stores/:id/backups')
  async backupOneStore(@Req() req: any, @Param('id') id: string) {
    const store = await this.controlDb
      .storesRepo()
      .findOne({ where: { id } });
    if (!store || store.status === 'DELETED') {
      throw new NotFoundException('Loja não encontrada.');
    }
    const res = await this.backupService.backupSingleStore(store, 'daily');
    await this.controlDb.logAdminAction({
      adminId: req.adminUser.id,
      adminEmail: req.adminUser.email,
      action: 'BACKUP_SINGLE_STORE',
      targetStoreId: store.id,
      targetStoreName: store.companyName,
      details: { filePath: res.filePath },
      ipAddress: req.ip,
    });
    return res;
  }

  @Post('stores/:id/restore')
  @HttpCode(200)
  async restoreOneStore(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: RestoreStoreBackupDto,
  ) {
    const res = await this.backupService.restoreSingleStoreFromBackup(
      id,
      dto.fileName,
    );
    await this.controlDb.logAdminAction({
      adminId: req.adminUser.id,
      adminEmail: req.adminUser.email,
      action: 'RESTORE_SINGLE_STORE',
      targetStoreId: id,
      details: { fileName: dto.fileName, restoredRows: res.restoredRows },
      ipAddress: req.ip,
    });
    return res;
  }

  @Get('stores/:id/export/json')
  async exportStoreJson(@Param('id') id: string, @Res() res: Response) {
    const payload = await this.backupService.exportStoreJson(id);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="export_loja_${id.slice(0, 8)}.json"`,
    );
    res.send(JSON.stringify(payload, null, 2));
  }

  @Get('stores/:id/export/xlsx')
  async exportStoreExcel(@Param('id') id: string, @Res() res: Response) {
    const buffer = await this.backupService.exportStoreExcelBuffer(id);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="export_loja_${id.slice(0, 8)}.xlsx"`,
    );
    res.send(buffer);
  }
}
