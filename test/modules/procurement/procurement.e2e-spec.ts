import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { ContractorController, WorkOrderController } from '../../../src/contractor/contractor.controller';
import { ContractorService } from '../../../src/contractor/contractor.service';
import { asUser, createModuleTestApp } from '../_shared/module-test-harness';

describe('Module: Procurement (Contractors & Work Orders)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createModuleTestApp({
      controllers: [ContractorController, WorkOrderController],
      providers: [
        { provide: ContractorService, useValue: { getContractors: jest.fn(async () => []) } },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows contractors.read on GET /api/contractors and denies when missing', async () => {
    const allowed = asUser({
      id: 168,
      email: 'admin@coimbatore.gov.in',
      role: 'tenant_admin',
      tenant_id: 'coimbatore',
      org_unit_id: null,
      access_scope: 'all_org_units',
      permissions: ['contractors.read'],
    });
    const denied = asUser({
      id: 173,
      email: 'electrician.thekkampatti@coimbatore.gov.in',
      role: 'electrician',
      tenant_id: 'coimbatore',
      org_unit_id: 39,
      access_scope: 'own_org_unit',
      permissions: [],
    });

    expect((await request(app.getHttpServer()).get('/api/contractors').set(allowed)).status).toBe(200);
    expect((await request(app.getHttpServer()).get('/api/contractors').set(denied)).status).toBe(403);
  });
});
