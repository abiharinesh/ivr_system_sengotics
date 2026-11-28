import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PropertyTaxController } from '../../../src/property-tax/property-tax.controller';
import { PropertyTaxService } from '../../../src/property-tax/property-tax.service';
import { MarketController } from '../../../src/market/market.controller';
import { MarketService } from '../../../src/market/market.service';
import { PenaltyController } from '../../../src/penalty/penalty.controller';
import { PenaltyService } from '../../../src/penalty/penalty.service';
import { asUser, createModuleTestApp } from '../_shared/module-test-harness';

describe('Module: Revenue (Property Tax, Markets, Penalties)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createModuleTestApp({
      controllers: [PropertyTaxController, MarketController, PenaltyController],
      providers: [
        { provide: PropertyTaxService, useValue: { listProperties: jest.fn(async () => []) } },
        { provide: MarketService, useValue: { listMarketDays: jest.fn(async () => []) } },
        { provide: PenaltyService, useValue: { listRules: jest.fn(async () => []) } },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces per-module revenue permissions independently', async () => {
    const taxOnly = asUser({
      id: 171,
      email: 'thekkampatti.vp@coimbatore.gov.in',
      role: 'panchayat_admin',
      tenant_id: 'coimbatore',
      org_unit_id: 39,
      access_scope: 'own_org_unit',
      permissions: ['property_tax.read'],
    });

    expect(
      (await request(app.getHttpServer()).get('/property-tax/properties?org_unit_id=39').set(taxOnly)).status,
    ).toBe(200);
    expect(
      (await request(app.getHttpServer()).get('/markets/days?org_unit_id=39').set(taxOnly)).status,
    ).toBe(403);
    expect(
      (await request(app.getHttpServer()).get('/penalties/rules?org_unit_id=39').set(taxOnly)).status,
    ).toBe(403);
  });
});
