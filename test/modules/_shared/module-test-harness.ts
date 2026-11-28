import { CanActivate, ExecutionContext, INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { JwtAuthGuard } from '../../../src/auth/guards/jwt-auth.guard';
import { AuthorizationGuard } from '../../../src/auth/guards/authorization.guard';
import { RolesGuard } from '../../../src/auth/guards/roles.guard';
import { FeatureGuard } from '../../../src/municipality/guards/feature.guard';
import { FeatureGateService } from '../../../src/core/rbac/feature-gate.service';
import { RbacService } from '../../../src/core/rbac/rbac.service';

export interface TestUserContext {
  id: number;
  email: string;
  role: string;
  tenant_id: string;
  org_unit_id: number | null;
  access_scope: string;
  is_super_admin?: boolean;
  permissions?: string[];
  disabledModules?: string[];
}

class HeaderJwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const raw = req.headers['x-test-user'];
    if (!raw) return false;
    req.user = JSON.parse(Array.isArray(raw) ? raw[0] : raw);
    return true;
  }
}

/**
 * Builds a real NestJS HTTP app for one or more controllers using the real
 * `AuthorizationGuard` and `FeatureGateService` evaluation contract backed by
 * per-request `x-test-user` entitlements.
 */
export async function createModuleTestApp(opts: {
  controllers: any[];
  providers?: any[];
}): Promise<INestApplication> {
  const rbacStub = {
    entitlementsFor: async (userId: number) => {
      const ctx = currentCtxByUser.get(userId);
      return {
        permissions: ctx?.permissions ?? [],
        screens: [],
        nav: [],
        roles: ctx
          ? [
              {
                id: 1,
                name: ctx.role,
                display_name: ctx.role,
                is_super_admin: Boolean(ctx.is_super_admin),
              },
            ]
          : [],
        isSuperAdmin: Boolean(ctx?.is_super_admin),
      };
    },
  };

  const gateStub = {
    checkOrThrow: async (evalCtx: {
      userId: number;
      tenantId: string;
      orgUnitId?: number | null;
      moduleKey?: string;
      permissionCode?: string;
    }) => {
      const ctx = currentCtxByUser.get(evalCtx.userId);
      if (!ctx) throw new Error('Forbidden');
      if (ctx.is_super_admin) return;
      if (ctx.tenant_id !== evalCtx.tenantId) {
        const { ForbiddenException } = await import('@nestjs/common');
        throw new ForbiddenException('Tenant mismatch');
      }
      if (
        evalCtx.moduleKey &&
        ctx.disabledModules?.includes(evalCtx.moduleKey)
      ) {
        const { ForbiddenException } = await import('@nestjs/common');
        throw new ForbiddenException(`Module ${evalCtx.moduleKey} disabled`);
      }
      if (
        evalCtx.permissionCode &&
        !(ctx.permissions ?? []).includes(evalCtx.permissionCode)
      ) {
        const { ForbiddenException } = await import('@nestjs/common');
        throw new ForbiddenException(
          `Missing permission ${evalCtx.permissionCode}`,
        );
      }
    },
  };

  const moduleRef = await Test.createTestingModule({
    controllers: opts.controllers,
    providers: [
      Reflector,
      AuthorizationGuard,
      RolesGuard,
      { provide: RbacService, useValue: rbacStub },
      { provide: FeatureGateService, useValue: gateStub },
      ...(opts.providers ?? []),
    ],
  })
    .overrideGuard(JwtAuthGuard)
    .useValue({
      canActivate(context: ExecutionContext) {
        const req = context.switchToHttp().getRequest();
        const ok = new HeaderJwtAuthGuard().canActivate(context);
        if (ok && req.user?.id != null) {
          currentCtxByUser.set(req.user.id, req.user);
        }
        return ok;
      },
    })
    .overrideGuard(FeatureGuard)
    .useValue({
      canActivate(context: ExecutionContext) {
        const req = context.switchToHttp().getRequest();
        const user: TestUserContext | undefined = req.user;
        if (!user) return false;
        if (user.is_super_admin) return true;
        return !(user.disabledModules ?? []).some((m) =>
          req.url.includes(m.replace(/_/g, '-')),
        );
      },
    })
    .compile();

  const app = moduleRef.createNestApplication();
  await app.init();
  return app;
}

const currentCtxByUser = new Map<number, TestUserContext>();

export function asUser(user: TestUserContext): Record<string, string> {
  return { 'x-test-user': JSON.stringify(user) };
}
