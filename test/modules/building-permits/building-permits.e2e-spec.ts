import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { BuildingPermitController } from '../../../src/building-permit/building-permit.controller';
import { BuildingPermitService } from '../../../src/building-permit/building-permit.service';
import { DocumentService } from '../../../src/core/document/document.service';
import { asUser, createModuleTestApp } from '../_shared/module-test-harness';

describe('Module: Building Permits', () => {
  let app: INestApplication;
  const service = {
    list: jest.fn(async () => [{ id: 1 }]),
    approve: jest.fn(async (_t, id) => ({ id, status: 'approved' })),
  };

  beforeAll(async () => {
    app = await createModuleTestApp({
      controllers: [BuildingPermitController],
      providers: [
        { provide: BuildingPermitService, useValue: service },
        { provide: DocumentService, useValue: {} },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces building_permits.read vs building_permits.approve', async () => {
    const reader = asUser({
      id: 171,
      email: 'thekkampatti.vp@coimbatore.gov.in',
      role: 'panchayat_admin',
      tenant_id: 'coimbatore',
      org_unit_id: 39,
      access_scope: 'own_org_unit',
      permissions: ['building_permits.read'],
    });

    expect(
      (await request(app.getHttpServer()).get('/api/building-permits').set(reader)).status,
    ).toBe(200);
    expect(
      (await request(app.getHttpServer()).post('/api/building-permits/1/approve').set(reader).send({})).status,
    ).toBe(403);

    const approver = asUser({
      id: 169,
      email: 'karamadai.union@coimbatore.gov.in',
      role: 'block_development_officer',
      tenant_id: 'coimbatore',
      org_unit_id: 22,
      access_scope: 'child_org_units',
      permissions: ['building_permits.read', 'building_permits.approve'],
    });
    expect(
      (await request(app.getHttpServer()).post('/api/building-permits/1/approve').set(approver).send({})).status,
    ).toBe(201);
  });
});
