import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { RbacController } from '../../../src/core/rbac/rbac.controller';
import { RbacAdminService } from '../../../src/core/rbac/rbac-admin.service';
import { RbacAnalyticsService } from '../../../src/core/rbac/rbac-analytics.service';
import { RoleTemplateService } from '../../../src/core/rbac/role-template.service';
import { asUser, createModuleTestApp } from '../_shared/module-test-harness';

describe('Module: RBAC & Role Console', () => {
  let app: INestApplication;
  const adminService = {
    listRoles: jest.fn(async () => [{ id: 10, name: 'panchayat_admin' }]),
    assignRole: jest.fn(async (_t, userId, _a, roleId, orgUnitId, isPrimary, scope) => ({
      id: 99,
      user_id: userId,
      role_id: roleId,
      org_unit_id: orgUnitId,
      access_scope: scope ?? (orgUnitId == null ? 'all_org_units' : 'own_org_unit'),
      is_primary: isPrimary,
    })),
    listScreens: jest.fn(async (isPlatformAdmin: boolean) => ({
      total: isPlatformAdmin ? 44 : 40,
      groups: [],
    })),
  };

  beforeAll(async () => {
    app = await createModuleTestApp({
      controllers: [RbacController],
      providers: [
        { provide: RbacAdminService, useValue: adminService },
        { provide: RbacAnalyticsService, useValue: {} },
        { provide: RoleTemplateService, useValue: {} },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows Coimbatore tenant_admin to list non-platform screens and roles', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/rbac/screens')
      .set(
        asUser({
          id: 168,
          email: 'admin@coimbatore.gov.in',
          role: 'tenant_admin',
          tenant_id: 'coimbatore',
          org_unit_id: null,
          access_scope: 'all_org_units',
          is_super_admin: false,
        }),
      );

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(40);
  });

  it('allows tenant-wide assignment with org_unit_id = null', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/rbac/assignments')
      .set(
        asUser({
          id: 168,
          email: 'admin@coimbatore.gov.in',
          role: 'tenant_admin',
          tenant_id: 'coimbatore',
          org_unit_id: null,
          access_scope: 'all_org_units',
        }),
      )
      .send({
        user_id: 168,
        role_id: 2,
        org_unit_id: null,
        access_scope: 'all_org_units',
        is_primary: true,
      });

    expect(res.status).toBe(201);
    expect(res.body.org_unit_id).toBeNull();
    expect(res.body.access_scope).toBe('all_org_units');
  });

  it('rejects non-admin roles (e.g. electrician) from RBAC management', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/rbac/roles')
      .set(
        asUser({
          id: 173,
          email: 'electrician.thekkampatti@coimbatore.gov.in',
          role: 'electrician',
          tenant_id: 'coimbatore',
          org_unit_id: 39,
          access_scope: 'own_org_unit',
        }),
      );

    expect(res.status).toBe(403);
  });
});
