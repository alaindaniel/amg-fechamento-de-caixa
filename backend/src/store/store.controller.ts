import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { StoreAuthGuard, StoreOwnerGuard } from '../auth/auth.guards';
import { BackupService } from '../backup/backup.service';
import { StoreService } from './store.service';
import {
  BatchSpreadsheetSyncDto,
  CreateExpenseDto,
  CreatePaymentMethodDto,
  CreateStoreUserDto,
  DeleteExpenseDto,
  UpdateExpenseDto,
  UpdatePaymentMethodDto,
  UpdateStoreSettingsDto,
  UpdateStoreUserDto,
  UpsertSpreadsheetCellDto,
} from './store.dto';

@Controller('store')
@UseGuards(StoreAuthGuard)
export class StoreController {
  constructor(
    private readonly storeService: StoreService,
    private readonly backupService: BackupService,
  ) {}

  @Get('context')
  async getContext(@Req() req: any) {
    return this.storeService.getStoreContext(
      req.storeContext.dataSource,
      req.storeContext.store,
      req.storeContext.user,
    );
  }

  @Put('settings')
  @UseGuards(StoreOwnerGuard)
  async updateSettings(@Req() req: any, @Body() dto: UpdateStoreSettingsDto) {
    return this.storeService.updateSettings(
      req.storeContext.dataSource,
      req.storeContext.user,
      dto,
    );
  }

  // Usuários / Operadores da Loja
  @Get('users')
  @UseGuards(StoreOwnerGuard)
  async listUsers(@Req() req: any) {
    return this.storeService.listStoreUsers(req.storeContext.dataSource);
  }

  @Post('users')
  @UseGuards(StoreOwnerGuard)
  async createUser(@Req() req: any, @Body() dto: CreateStoreUserDto) {
    return this.storeService.createStoreUser(
      req.storeContext.dataSource,
      req.storeContext.user,
      dto,
    );
  }

  @Patch('users/:id')
  @UseGuards(StoreOwnerGuard)
  async updateUser(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateStoreUserDto,
  ) {
    return this.storeService.updateStoreUser(
      req.storeContext.dataSource,
      req.storeContext.user,
      id,
      dto,
    );
  }

  // Formas de Pagamento
  @Get('payment-methods')
  async listPaymentMethods(@Req() req: any) {
    return this.storeService.listPaymentMethods(req.storeContext.dataSource);
  }

  @Post('payment-methods')
  @UseGuards(StoreOwnerGuard)
  async createPaymentMethod(
    @Req() req: any,
    @Body() dto: CreatePaymentMethodDto,
  ) {
    return this.storeService.createPaymentMethod(
      req.storeContext.dataSource,
      req.storeContext.user,
      dto,
    );
  }

  @Patch('payment-methods/:id')
  @UseGuards(StoreOwnerGuard)
  async updatePaymentMethod(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdatePaymentMethodDto,
  ) {
    return this.storeService.updatePaymentMethod(
      req.storeContext.dataSource,
      req.storeContext.user,
      id,
      dto,
    );
  }

  // Grade Estilo Planilha (Mês / Célula Auto-save / Sincronização Offline)
  @Get('spreadsheet/:year/:month')
  async getSpreadsheetMonth(
    @Req() req: any,
    @Param('year', ParseIntPipe) year: number,
    @Param('month', ParseIntPipe) month: number,
  ) {
    return this.storeService.getSpreadsheetMonth(
      req.storeContext.dataSource,
      year,
      month,
    );
  }

  @Put('spreadsheet/cell')
  async upsertCell(@Req() req: any, @Body() dto: UpsertSpreadsheetCellDto) {
    return this.storeService.upsertSpreadsheetCell(
      req.storeContext.dataSource,
      req.storeContext.user,
      dto,
    );
  }

  @Post('spreadsheet/batch')
  async syncBatch(@Req() req: any, @Body() dto: BatchSpreadsheetSyncDto) {
    return this.storeService.syncBatchCells(
      req.storeContext.dataSource,
      req.storeContext.user,
      dto,
    );
  }

  // Despesas CMV / DIV com dupla confirmação
  @Get('expenses')
  async listExpenses(
    @Req() req: any,
    @Query('year') yearStr?: string,
    @Query('month') monthStr?: string,
  ) {
    const year = parseInt(yearStr || '2026', 10);
    const month = monthStr ? parseInt(monthStr, 10) : undefined;
    return this.storeService.listExpenses(
      req.storeContext.dataSource,
      year,
      month,
    );
  }

  @Post('expenses')
  async createExpense(@Req() req: any, @Body() dto: CreateExpenseDto) {
    return this.storeService.createExpense(
      req.storeContext.dataSource,
      req.storeContext.user,
      dto,
    );
  }

  @Patch('expenses/:id')
  async updateExpense(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateExpenseDto,
  ) {
    return this.storeService.updateExpense(
      req.storeContext.dataSource,
      req.storeContext.user,
      id,
      dto,
    );
  }

  @Delete('expenses/:id')
  async deleteExpense(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: DeleteExpenseDto,
  ) {
    return this.storeService.deleteExpense(
      req.storeContext.dataSource,
      req.storeContext.user,
      id,
      dto,
    );
  }

  // Dashboard Anual, Relatórios Mensais e Auditoria
  @Get('reports/:year')
  async getReports(
    @Req() req: any,
    @Param('year', ParseIntPipe) year: number,
  ) {
    return this.storeService.getDashboardAndReports(
      req.storeContext.dataSource,
      year,
    );
  }

  @Get('audit-logs')
  async getAuditLogs(@Req() req: any) {
    return this.storeService.listAuditLogs(req.storeContext.dataSource);
  }

  // Exportação própria da loja (JSON e Excel .xlsx)
  @Get('export/json')
  @UseGuards(StoreOwnerGuard)
  async exportJson(@Req() req: any, @Res() res: Response) {
    const payload = await this.backupService.exportStoreJson(
      req.storeContext.storeId,
    );
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="dados_loja_${req.storeContext.store.slug}.json"`,
    );
    res.send(JSON.stringify(payload, null, 2));
  }

  @Get('export/xlsx')
  @UseGuards(StoreOwnerGuard)
  async exportExcel(@Req() req: any, @Res() res: Response) {
    const buffer = await this.backupService.exportStoreExcelBuffer(
      req.storeContext.storeId,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="fechamento_${req.storeContext.store.slug}.xlsx"`,
    );
    res.send(buffer);
  }
}
