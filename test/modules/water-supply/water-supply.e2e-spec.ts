import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { WaterSupplyController } from '../../../src/water-supply/water-supply.controller';
import { WaterSupplyService } from '../../../src/water-supply/water-supply.service';
import { asUser, createModuleTestApp } from '../_shared/module-test-harness';

describe('Module: Water Supply', () => {
  let app: INestApplication;
  const service = {
    findPipelines: jest.fn(async () => [{ id: 1, name: 'Main Line' }]),
  };

  beforeAll(async () => {
    app = await createModuleTestApp({
      controllers: [WaterSupplyController],
      providers: [{ provide: WaterSupplyService, useValue: service }],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows reading pipelines when water_supply.read is granted', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/water-supply/pipelines?org_unit_id=39')
      .set(
        asUser({
          id: 171,
          email: 'thekkampatti.vp@coimbatore.gov.in',
          role: 'panchayat_admin',
          tenant_id: 'coimbatore',
          org_unit_id: 39,
          access_scope: 'own_org_unit',
          permissions: ['water_supply.read'],
        }),
      );
    expect(res.status).toBe(200);
  });

  it('denies access when water_supply.read is missing or branch feature is disabled', async () => {
    const noPerm = await request(app.getHttpServer())
      .get('/api/water-supply/pipelines?org_unit_id=39')
      .set(
        asUser({
          id: 171,
          email: 'thekkampatti.vp@coimbatore.gov.in',
          role: 'panchayat_admin',
          tenant_id: 'coimbatore',
          org_unit_id: 39,
          access_scope: 'own_org_unit',
          permissions: [],
        }),
      );
    expect(noPerm.status).toBe(403);

    const disabled = await request(app.getHttpServer())
      .get('/api/water-supply/pipelines?org_unit_id=39')
      .set(
        asUser({
          id: 171,
          email: 'thekkampatti.vp@coimbatore.gov.in',
          role: 'panchayat_admin',
          tenant_id: 'coimbatore',
          org_unit_id: 39,
          access_scope: 'own_org_unit',
          permissions: ['water_supply.read'],
          disabledModules: ['water_supply_mgmt'],
        }),
      );
    expect(disabled.status).toBe(403);
  });
});
