import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { SolidWasteController } from '../../../src/solid-waste/solid-waste.controller';
import { SolidWasteService } from '../../../src/solid-waste/solid-waste.service';
import { asUser, createModuleTestApp } from '../_shared/module-test-harness';

describe('Module: Solid Waste', () => {
  let app: INestApplication;
  const service = {
    listBins: jest.fn(async () => [{ id: 1, code: 'BIN-1' }]),
    createBin: jest.fn(async (_t, _o, _u, dto) => ({ id: 2, ...dto })),
  };

  beforeAll(async () => {
    app = await createModuleTestApp({
      controllers: [SolidWasteController],
      providers: [{ provide: SolidWasteService, useValue: service }],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows reading bins with solid_waste.read and denies creating bins without solid_waste.write', async () => {
    const reader = asUser({
      id: 171,
      email: 'thekkampatti.vp@coimbatore.gov.in',
      role: 'panchayat_admin',
      tenant_id: 'coimbatore',
      org_unit_id: 39,
      access_scope: 'own_org_unit',
      permissions: ['solid_waste.read'],
    });

    const getRes = await request(app.getHttpServer())
      .get('/api/solid-waste/bins')
      .set(reader);
    expect(getRes.status).toBe(200);

    const postRes = await request(app.getHttpServer())
      .post('/api/solid-waste/bins')
      .set(reader)
      .send({ code: 'BIN-2', location: 'Main Rd' });
    expect(postRes.status).toBe(403);
  });
});
