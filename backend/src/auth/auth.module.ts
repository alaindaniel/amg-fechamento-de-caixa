import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { AdminAuthController, StoreAuthController } from './auth.controller';
import {
  AdminAuthGuard,
  StoreAuthGuard,
  StoreOwnerGuard,
} from './auth.guards';

@Global()
@Module({
  imports: [JwtModule.register({})],
  controllers: [StoreAuthController, AdminAuthController],
  providers: [AuthService, AdminAuthGuard, StoreAuthGuard, StoreOwnerGuard],
  exports: [
    JwtModule,
    AuthService,
    AdminAuthGuard,
    StoreAuthGuard,
    StoreOwnerGuard,
  ],
})
export class AuthModule {}
