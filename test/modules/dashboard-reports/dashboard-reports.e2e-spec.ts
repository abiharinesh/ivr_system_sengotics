import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DashboardController } from '../../../src/dashboard/dashboard.controller';
import { DashboardService } from '../../../src/dashboard/dashboard.service';
import { ReportsController } from '../../../src/reports/reports.controller';
import { ReportsService } from '../../../src/reports/reports.service';
import { ServiceAnalyticsService } from '../../../src/reports/service-analytics.service';
import { PrismaService } from '../../../src/prisma/prisma.service';
import { AuditService } from '../../../src/core/audit/audit.service';
import { asUser, createModuleTestApp } from '../_shared/module-test-harness';

describe('Module: Dashboard & Reports', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createModuleTestApp({
      controllers: [DashboardController, ReportsController],
      providers: [
        { provide: DashboardService, useValue: { forUser: jest.fn(async () => ({ widgets: [] })) } },
        { provide: ReportsService, useValue: { getSavedReports: jest.fn(async () => []) } },
        { provide: ServiceAnalyticsService, useValue: { overview: jest.fn(async () => ({})) } },
        { provide: PrismaService, useValue: { dashboardWidget: { findMany: jest.fn(async () => []) } } },
        { provide: AuditService, useValue: { log: jest.fn() } },
        { provide: EventEmitter2, useValue: new EventEmitter2() },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires dashboard.configure to read widget palette, while allowing /api/dashboard for authenticated users', async () => {
    const basic = asUser({
      id: 173,
      email: 'electrician.thekkampatti@coimbatore.gov.in',
      role: 'electrician',
      tenant_id: 'coimbatore',
      org_unit_id: 39,
      access_scope: 'own_org_unit',
      permissions: ['complaints.read'],
    });

    expect((await request(app.getHttpServer()).get('/api/dashboard').set(basic)).status).toBe(200);
    expect((await request(app.getHttpServer()).get('/api/dashboard/widgets').set(basic)).status).toBe(403);
    expect((await request(app.getHttpServer()).get('/api/admin/reports/saved').set(basic)).status).toBe(403);
  });
});
