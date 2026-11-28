import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { VitalEventsController } from '../../../src/vital-events/vital-events.controller';
import { VitalEventsService } from '../../../src/vital-events/vital-events.service';
import { DocumentService } from '../../../src/core/document/document.service';
import { asUser, createModuleTestApp } from '../_shared/module-test-harness';

describe('Module: Vital Events', () => {
  let app: INestApplication;
  const service = {
    list: jest.fn(async () => [{ id: 1 }]),
    register: jest.fn(async (_t, id) => ({ id, status: 'registered' })),
  };

  beforeAll(async () => {
    app = await createModuleTestApp({
      controllers: [VitalEventsController],
      providers: [
        { provide: VitalEventsService, useValue: service },
        { provide: DocumentService, useValue: {} },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces vital_events.read vs vital_events.approve', async () => {
    const reader = asUser({
      id: 171,
      email: 'thekkampatti.vp@coimbatore.gov.in',
      role: 'panchayat_admin',
      tenant_id: 'coimbatore',
      org_unit_id: 39,
      access_scope: 'own_org_unit',
      permissions: ['vital_events.read'],
    });

    expect(
      (await request(app.getHttpServer()).get('/api/vital-events').set(reader)).status,
    ).toBe(200);
    expect(
      (await request(app.getHttpServer()).post('/api/vital-events/1/register').set(reader).send({})).status,
    ).toBe(403);
  });
});
