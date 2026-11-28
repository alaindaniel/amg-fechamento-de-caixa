import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import {
  AdminLoginDto,
  ChangePasswordDto,
  RefreshTokenDto,
  StoreLoginDto,
} from './auth.dto';
import { AdminAuthGuard, StoreAuthGuard } from './auth.guards';

@Controller('auth')
export class StoreAuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async login(@Body() dto: StoreLoginDto) {
    return this.authService.storeLogin(dto);
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.storeRefresh(dto.refreshToken);
  }

  @Get('me')
  @UseGuards(StoreAuthGuard)
  async me(@Req() req: any) {
    return {
      user: req.storeContext.user,
      companyName: req.storeContext.store.companyName,
      cnpj: req.storeContext.store.cnpj,
    };
  }

  @Post('change-password')
  @HttpCode(200)
  @UseGuards(StoreAuthGuard)
  async changePassword(@Req() req: any, @Body() dto: ChangePasswordDto) {
    return this.authService.storeChangePassword(
      req.storeContext.storeId,
      req.storeContext.user.id,
      dto,
    );
  }
}

@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  async login(@Body() dto: AdminLoginDto, @Req() req: any) {
    return this.authService.adminLogin(dto, req.ip);
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.adminRefresh(dto.refreshToken);
  }

  @Get('me')
  @UseGuards(AdminAuthGuard)
  async me(@Req() req: any) {
    return { admin: req.adminUser };
  }

  @Post('change-password')
  @HttpCode(200)
  @UseGuards(AdminAuthGuard)
  async changePassword(@Req() req: any, @Body() dto: ChangePasswordDto) {
    return this.authService.adminChangePassword(req.adminUser.id, dto);
  }
}
