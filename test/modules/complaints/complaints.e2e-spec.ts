import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PanchayatAdminController } from '../../../src/panchayat-admin/panchayat-admin.controller';
import { PanchayatAdminService } from '../../../src/panchayat-admin/panchayat-admin.service';
import { ElectricianOpsService } from '../../../src/field-ops/field-ops.service';
import { PlumberOpsService } from '../../../src/plumber/plumber-ops.service';
import { VoiceBotController } from '../../../src/voice-bot/voice-bot.controller';
import { VoiceBotService } from '../../../src/voice-bot/voice-bot.service';
import { asUser, createModuleTestApp } from '../_shared/module-test-harness';

describe('Module: Complaints & VoiceBot Routing', () => {
  let app: INestApplication;

  const adminService = {
    listComplaints: jest.fn(async (orgUnitId, tenantId, scope) => ({
      orgUnitId,
      tenantId,
      scope,
      items: [],
    })),
    assignElectrician: jest.fn(async (_pid, id, electricianId) => ({
      id,
      assigned_electrician_id: electricianId,
      status: 'assigned',
    })),
  };

  const voiceBotService = {
    createBotComplaint: jest.fn(async (body: any) => {
      if (body.issue_description === 'DB_ERROR') {
        throw new Error('DB write failed');
      }
      if (!body.branch_code && !body.ivr_number) {
        return {
          success: true,
          complaint_id: 'REV-501',
          service: 'street_light',
          ward: null,
          branch: null,
          message: 'Complaint #REV-501 queued for manual branch routing review.',
        };
      }
      return {
        success: true,
        complaint_id: 'KMD-VP-16-502',
        service: 'street_light',
        ward: 3,
        branch: 'Thekkampatti Village Panchayat',
        message: 'Complaint #KMD-VP-16-502 successfully registered for Thekkampatti Village Panchayat.',
      };
    }),
  };

  beforeAll(async () => {
    app = await createModuleTestApp({
      controllers: [PanchayatAdminController, VoiceBotController],
      providers: [
        { provide: PanchayatAdminService, useValue: adminService },
        { provide: ElectricianOpsService, useValue: {} },
        { provide: PlumberOpsService, useValue: {} },
        { provide: VoiceBotService, useValue: voiceBotService },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows Coimbatore tenant_admin (org_unit_id = null, all_org_units) to list complaints', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/admin/complaints')
      .set(
        asUser({
          id: 168,
          email: 'admin@coimbatore.gov.in',
          role: 'tenant_admin',
          tenant_id: 'coimbatore',
          org_unit_id: null,
          access_scope: 'all_org_units',
          permissions: ['complaints.read'],
        }),
      );

    expect(res.status).toBe(200);
    expect(res.body.tenantId).toBe('coimbatore');
    expect(res.body.scope).toBe('all_org_units');
  });

  it('rejects assigning an electrician when complaints.assign is absent', async () => {
    const res = await request(app.getHttpServer())
      .patch('/api/admin/complaints/10/assign-electrician')
      .set(
        asUser({
          id: 171,
          email: 'thekkampatti.vp@coimbatore.gov.in',
          role: 'panchayat_admin',
          tenant_id: 'coimbatore',
          org_unit_id: 39,
          access_scope: 'own_org_unit',
          permissions: ['complaints.read'],
        }),
      )
      .send({ electrician_user_id: 173 });

    expect(res.status).toBe(403);
  });

  it('allows assigning an electrician when complaints.assign is granted', async () => {
    const res = await request(app.getHttpServer())
      .patch('/api/admin/complaints/10/assign-electrician')
      .set(
        asUser({
          id: 171,
          email: 'thekkampatti.vp@coimbatore.gov.in',
          role: 'panchayat_admin',
          tenant_id: 'coimbatore',
          org_unit_id: 39,
          access_scope: 'own_org_unit',
          permissions: ['complaints.read', 'complaints.assign'],
        }),
      )
      .send({ electrician_user_id: 173 });

    expect(res.status).toBe(200);
    expect(res.body.assigned_electrician_id).toBe(173);
  });

  it('routes unresolvable IVR complaints to manual_review instead of org_unit #1', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/bot/create-complaint')
      .send({ service_type: 'street_light', issue_description: 'Lamp off' });

    expect(res.status).toBe(200);
    expect(res.body.complaint_id).toBe('REV-501');
    expect(res.body.branch).toBeNull();
  });

  it('never reports a failed save as success on voice-bot complaint creation', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/bot/create-complaint')
      .send({ service_type: 'street_light', issue_description: 'DB_ERROR' });

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    expect(res.body.complaint_id).toBeNull();
  });
});
