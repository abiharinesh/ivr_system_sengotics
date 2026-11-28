import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PanchayatAdminController } from '../../../src/panchayat-admin/panchayat-admin.controller';
import { PanchayatAdminService } from '../../../src/panchayat-admin/panchayat-admin.service';
import { ElectricianOpsService } from '../../../src/field-ops/field-ops.service';
import { PlumberOpsService } from '../../../src/plumber/plumber-ops.service';
import { asUser, createModuleTestApp } from '../_shared/module-test-harness';

describe('Module: Street Lights', () => {
  let app: INestApplication;
  const service = {
    listPoles: jest.fn(async () => [{ id: 1, pole_number: 'CBE-P1' }]),
    createPole: jest.fn(async (_pid, body) => ({ id: 2, ...body })),
    deletePole: jest.fn(async (_pid, id) => ({ deleted: id })),
  };

  beforeAll(async () => {
    app = await createModuleTestApp({
      controllers: [PanchayatAdminController],
      providers: [
        { provide: PanchayatAdminService, useValue: service },
        { provide: ElectricianOpsService, useValue: {} },
        { provide: PlumberOpsService, useValue: {} },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows reading poles with street_lights.read', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/admin/poles')
      .set(
        asUser({
          id: 171,
          email: 'thekkampatti.vp@coimbatore.gov.in',
          role: 'panchayat_admin',
          tenant_id: 'coimbatore',
          org_unit_id: 39,
          access_scope: 'own_org_unit',
          permissions: ['street_lights.read'],
        }),
      );
    expect(res.status).toBe(200);
  });

  it('denies creating or deleting poles without street_lights.write / street_lights.delete', async () => {
    const user = asUser({
      id: 171,
      email: 'thekkampatti.vp@coimbatore.gov.in',
      role: 'panchayat_admin',
      tenant_id: 'coimbatore',
      org_unit_id: 39,
      access_scope: 'own_org_unit',
      permissions: ['street_lights.read'],
    });

    const createRes = await request(app.getHttpServer())
      .post('/api/admin/poles')
      .set(user)
      .send({ pole_number: 'P-99' });
    expect(createRes.status).toBe(403);

    const delRes = await request(app.getHttpServer())
      .delete('/api/admin/poles/1')
      .set(user);
    expect(delRes.status).toBe(403);
  });
});
