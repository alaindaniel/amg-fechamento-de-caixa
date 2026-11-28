import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ControlDatabaseService } from '../database/control-database.service';
import { TenantConnectionManager } from '../database/tenant-connection.manager';

export interface AdminJwtPayload {
  sub: string;
  email: string;
  name: string;
  scope: 'ADMIN';
  mustChangePassword?: boolean;
}

export interface StoreJwtPayload {
  sub: string;
  storeId: string;
  email: string;
  name: string;
  role: 'OWNER' | 'OPERATOR';
  scope: 'STORE';
  impersonatedByAdminEmail?: string;
}

function extractBearerToken(req: any): string {
  const auth = req.headers?.authorization || '';
  if (!auth.startsWith('Bearer ')) {
    throw new UnauthorizedException('Sessão expirada ou não autenticada. Faça login novamente.');
  }
  return auth.slice(7).trim();
}

@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly controlDb: ControlDatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const token = extractBearerToken(req);

    let payload: AdminJwtPayload;
    try {
      payload = await this.jwt.verifyAsync<AdminJwtPayload>(token, {
        secret: process.env.JWT_ACCESS_SECRET,
      });
    } catch {
      throw new UnauthorizedException('Sessão administrativa inválida ou expirada.');
    }

    if (payload.scope !== 'ADMIN') {
      throw new ForbiddenException('Acesso exclusivo do Administrador Master.');
    }

    const admin = await this.controlDb
      .adminsRepo()
      .findOne({ where: { id: payload.sub } });
    if (!admin) {
      throw new UnauthorizedException('Conta administrativa não encontrada.');
    }

    const path: string = req.originalUrl || req.url || '';
    const allowedWhileMustChange =
      path.includes('/admin/auth/change-password') ||
      path.includes('/admin/auth/me') ||
      path.includes('/admin/auth/logout');

    if (admin.mustChangePassword && !allowedWhileMustChange) {
      throw new ForbiddenException({
        code: 'MUST_CHANGE_PASSWORD',
        message:
          'Por segurança, altere sua senha inicial antes de acessar o painel administrativo.',
      });
    }

    req.adminUser = {
      id: admin.id,
      email: admin.email,
      name: admin.name,
      mustChangePassword: admin.mustChangePassword,
    };
    return true;
  }
}

@Injectable()
export class StoreAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly poolManager: TenantConnectionManager,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();

    // Regra de segurança absoluta: rejeita tentativas explícitas de injetar storeId pela requisição
    if (
      req.headers?.['x-store-id'] ||
      req.headers?.['x-tenant-id'] ||
      req.query?.storeId ||
      req.query?.tenantId
    ) {
      throw new ForbiddenException(
        'Identificador de loja não pode ser enviado pelo navegador.',
      );
    }

    const token = extractBearerToken(req);
    let payload: StoreJwtPayload;
    try {
      payload = await this.jwt.verifyAsync<StoreJwtPayload>(token, {
        secret: process.env.JWT_ACCESS_SECRET,
      });
    } catch {
      throw new UnauthorizedException('Sua sessão expirou. Entre novamente.');
    }

    if (payload.scope !== 'STORE' || !payload.storeId) {
      throw new ForbiddenException('Token inválido para acesso de loja.');
    }

    const isSupportImpersonation = Boolean(payload.impersonatedByAdminEmail);
    const { dataSource, store } = await this.poolManager.getStoreDataSource(
      payload.storeId,
      { bypassSubscriptionBlock: isSupportImpersonation },
    );

    req.storeContext = {
      storeId: store.id,
      store,
      dataSource,
      user: {
        id: payload.sub,
        email: payload.email,
        name: payload.name,
        role: payload.role,
        impersonatedByAdminEmail: payload.impersonatedByAdminEmail || null,
      },
    };
    return true;
  }
}

@Injectable()
export class StoreOwnerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const role = req.storeContext?.user?.role;
    if (role !== 'OWNER') {
      throw new ForbiddenException(
        'Esta opção é exclusiva do proprietário da loja.',
      );
    }
    return true;
  }
}
