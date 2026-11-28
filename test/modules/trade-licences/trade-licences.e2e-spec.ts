import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { TradeLicenceController } from '../../../src/trade-licence/trade-licence.controller';
import { TradeLicenceService } from '../../../src/trade-licence/trade-licence.service';
import { DocumentService } from '../../../src/core/document/document.service';
import { asUser, createModuleTestApp } from '../_shared/module-test-harness';

describe('Module: Trade Licences', () => {
  let app: INestApplication;
  const service = {
    list: jest.fn(async () => [{ id: 1 }]),
    approve: jest.fn(async (_t, id) => ({ id, status: 'approved' })),
  };

  beforeAll(async () => {
    app = await createModuleTestApp({
      controllers: [TradeLicenceController],
      providers: [
        { provide: TradeLicenceService, useValue: service },
        { provide: DocumentService, useValue: {} },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces trade_licences.read vs trade_licences.approve', async () => {
    const reader = asUser({
      id: 171,
      email: 'thekkampatti.vp@coimbatore.gov.in',
      role: 'panchayat_admin',
      tenant_id: 'coimbatore',
      org_unit_id: 39,
      access_scope: 'own_org_unit',
      permissions: ['trade_licences.read'],
    });

    expect(
      (await request(app.getHttpServer()).get('/api/trade-licences').set(reader)).status,
    ).toBe(200);
    expect(
      (await request(app.getHttpServer()).post('/api/trade-licences/1/approve').set(reader).send({})).status,
    ).toBe(403);
  });
});
