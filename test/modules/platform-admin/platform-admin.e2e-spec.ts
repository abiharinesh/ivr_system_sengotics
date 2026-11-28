import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { TenantController } from '../../../src/super-admin/tenant.controller';
import { TenantService } from '../../../src/core/tenant/tenant.service';
import { TenantProvisioningService } from '../../../src/super-admin/tenant-provisioning.service';
import { PrismaService } from '../../../src/prisma/prisma.service';
import { PermissionCacheService } from '../../../src/core/rbac/permission-cache.service';
import { SuperAdminZoneController } from '../../../src/zone/zone.controller';
import { ZoneService } from '../../../src/zone/zone.service';
import { asUser, createModuleTestApp } from '../_shared/module-test-harness';

describe('Module: Platform Admin Boundary', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createModuleTestApp({
      controllers: [TenantController, SuperAdminZoneController],
      providers: [
        { provide: TenantService, useValue: { listTenants: jest.fn(async () => []) } },
        { provide: TenantProvisioningService, useValue: {} },
        { provide: PrismaService, useValue: {} },
        { provide: PermissionCacheService, useValue: { invalidateTenant: jest.fn() } },
        { provide: ZoneService, useValue: { listAll: jest.fn(async () => []) } },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows super_admin to access platform-only endpoints', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/superadmin/zones')
      .set(
        asUser({
          id: 8,
          email: 'superadmin@sengotics.com',
          role: 'super_admin',
          tenant_id: '__system__',
          org_unit_id: null,
          access_scope: 'all_org_units',
          is_super_admin: true,
        }),
      );
    expect(res.status).toBe(200);
  });

  it('rejects Coimbatore tenant_admin from platform-only endpoints', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/superadmin/zones')
      .set(
        asUser({
          id: 168,
          email: 'admin@coimbatore.gov.in',
          role: 'tenant_admin',
          tenant_id: 'coimbatore',
          org_unit_id: null,
          access_scope: 'all_org_units',
          is_super_admin: false,
          permissions: ['zones.read', 'rbac.manage'],
        }),
      );
    expect(res.status).toBe(403);
  });
});
