/**
 * Seed DashboardWidget and RoleDashboard entries for:
 * - __system__ (super_admin)
 * - coimbatore (tenant_admin, district_panchayat_officer, municipal_commissioner,
 *   block_development_officer, executive_officer, panchayat_admin)
 *
 * Run: node prisma/seed-dashboards.js
 */
require('dotenv').config();
const { makeClient } = require('./db');

const WIDGET_DEFS = {
  __system__: [
    { code: 'platform_active_tenants', title: 'Active Tenants', widget_type: 'kpi', data_source: 'platform', default_size: 'small' },
    { code: 'platform_total_org_units', title: 'Total Org Units', widget_type: 'counter', data_source: 'platform', default_size: 'small' },
    { code: 'platform_exotel_numbers', title: 'Active Exotel Numbers', widget_type: 'counter', data_source: 'platform', default_size: 'small' },
    { code: 'platform_audit_events', title: 'Platform Audit Events', widget_type: 'counter', data_source: 'audit', default_size: 'small' },
    { code: 'platform_complaints_by_tenant', title: 'Complaints Volume by Tenant', widget_type: 'bar_chart', data_source: 'complaints', default_size: 'medium' },
    { code: 'platform_module_adoption', title: 'Tenant Module Adoption', widget_type: 'pie_chart', data_source: 'platform', default_size: 'medium' },
    { code: 'platform_tenant_health', title: 'Tenant Onboarding & Health', widget_type: 'table', data_source: 'platform', default_size: 'large' },
  ],
  coimbatore: [
    // KPI / Counters
    { code: 'complaints_open', title: 'Open Complaints', widget_type: 'kpi', data_source: 'complaints', default_size: 'small' },
    { code: 'complaints_overdue', title: 'Overdue SLA', widget_type: 'kpi', data_source: 'sla', default_size: 'small' },
    { code: 'sla_compliance', title: 'SLA Compliance %', widget_type: 'kpi', data_source: 'sla', default_size: 'small' },
    { code: 'resolution_time', title: 'Avg Resolution Time', widget_type: 'kpi', data_source: 'complaints', default_size: 'small' },
    { code: 'tax_collected', title: 'Total Tax Collected', widget_type: 'kpi', data_source: 'revenue', default_size: 'small' },
    { code: 'bins_red', title: 'Bins Overdue / Red', widget_type: 'kpi', data_source: 'solid_waste', default_size: 'small' },
    { code: 'permits_pending', title: 'Pending Building Permits', widget_type: 'kpi', data_source: 'permits', default_size: 'small' },
    { code: 'licences_active', title: 'Active Trade Licences', widget_type: 'counter', data_source: 'licences', default_size: 'small' },
    { code: 'tenders_open', title: 'Active Rural Tenders', widget_type: 'counter', data_source: 'tenders', default_size: 'small' },
    { code: 'certificates_pending', title: 'Pending Certificates', widget_type: 'counter', data_source: 'certificates', default_size: 'small' },
    { code: 'poles_count', title: 'Active Poles (Street Lights)', widget_type: 'counter', data_source: 'street_lights', default_size: 'small' },
    { code: 'tanks_count', title: 'Water Tanks / Borewells', widget_type: 'counter', data_source: 'water_supply', default_size: 'small' },
    { code: 'births_registered', title: 'Births Registered', widget_type: 'counter', data_source: 'vital_events', default_size: 'small' },
    { code: 'deaths_registered', title: 'Deaths Registered', widget_type: 'counter', data_source: 'vital_events', default_size: 'small' },
    // Charts & Maps
    { code: 'complaints_trend', title: '30-Day Complaint Trend', widget_type: 'bar_chart', data_source: 'complaints', default_size: 'medium' },
    { code: 'complaints_by_category', title: 'Complaints by Category', widget_type: 'pie_chart', data_source: 'complaints', default_size: 'medium' },
    { code: 'complaints_by_child_vp', title: 'Complaints by Child Unit', widget_type: 'bar_chart', data_source: 'complaints', default_size: 'medium' },
    { code: 'revenue_mix', title: 'Revenue Mix', widget_type: 'pie_chart', data_source: 'revenue', default_size: 'medium' },
    { code: 'tax_collection_trend', title: 'Tax Collection Trend', widget_type: 'bar_chart', data_source: 'revenue', default_size: 'medium' },
    { code: 'bin_fill_map', title: 'Waste Bin Fill Map', widget_type: 'map', data_source: 'solid_waste', default_size: 'medium' },
    { code: 'permits_by_stage', title: 'Permits by Stage', widget_type: 'pie_chart', data_source: 'permits', default_size: 'medium' },
    { code: 'collection_progress', title: 'Solid Waste Route Progress', widget_type: 'kpi', data_source: 'solid_waste', default_size: 'medium' },
    // Tables
    { code: 'complaints_by_branch', title: 'Branch-Wise Pending Queue', widget_type: 'table', data_source: 'complaints', default_size: 'medium' },
    { code: 'complaints_escalated', title: 'Escalated / Manual Review Rural Complaints', widget_type: 'table', data_source: 'complaints', default_size: 'large' },
    { code: 'complaints_unassigned', title: 'Unassigned / Reassign Required Complaints', widget_type: 'table', data_source: 'complaints', default_size: 'large' },
    { code: 'complaints_open_list', title: 'Pending Complaints & Worker Assignment', widget_type: 'table', data_source: 'complaints', default_size: 'large' },
    { code: 'tax_defaulters_list', title: 'Top Tax Defaulters', widget_type: 'table', data_source: 'revenue', default_size: 'medium' },
    { code: 'licences_expiring_list', title: 'Expiring Trade Licences', widget_type: 'table', data_source: 'licences', default_size: 'medium' },
  ],
};

const ROLE_LAYOUTS = {
  __system__: {
    super_admin: [
      'platform_active_tenants',
      'platform_total_org_units',
      'platform_exotel_numbers',
      'platform_audit_events',
      'platform_complaints_by_tenant',
      'platform_module_adoption',
      'platform_tenant_health',
    ],
  },
  coimbatore: {
    tenant_admin: [
      'complaints_open',
      'complaints_overdue',
      'sla_compliance',
      'tax_collected',
      'complaints_trend',
      'complaints_by_category',
      'revenue_mix',
      'complaints_by_branch',
    ],
    district_panchayat_officer: [
      'complaints_open',
      'complaints_overdue',
      'resolution_time',
      'tenders_open',
      'complaints_by_child_vp',
      'complaints_by_category',
      'complaints_escalated',
    ],
    municipal_commissioner: [
      'complaints_open',
      'bins_red',
      'permits_pending',
      'tax_collected',
      'bin_fill_map',
      'tax_collection_trend',
      'permits_by_stage',
      'tax_defaulters_list',
    ],
    block_development_officer: [
      'complaints_open',
      'complaints_overdue',
      'resolution_time',
      'certificates_pending',
      'complaints_by_child_vp',
      'complaints_by_category',
      'complaints_unassigned',
    ],
    executive_officer: [
      'complaints_open',
      'sla_compliance',
      'bins_red',
      'tax_collected',
      'complaints_trend',
      'revenue_mix',
      'complaints_open_list',
    ],
    panchayat_admin: [
      'complaints_open',
      'complaints_overdue',
      'poles_count',
      'tanks_count',
      'complaints_by_category',
      'complaints_trend',
      'complaints_open_list',
    ],
  },
};

async function main() {
  const { prisma, close } = makeClient({ max: 2 });
  try {
    for (const [tenantId, defs] of Object.entries(WIDGET_DEFS)) {
      const idByCode = new Map();
      for (const w of defs) {
        const saved = await prisma.dashboardWidget.upsert({
          where: { tenant_id_code: { tenant_id: tenantId, code: w.code } },
          create: {
            tenant_id: tenantId,
            code: w.code,
            title: w.title,
            widget_type: w.widget_type,
            data_source: w.data_source,
            query_config: {},
            default_size: w.default_size,
            is_active: true,
          },
          update: {
            title: w.title,
            widget_type: w.widget_type,
            data_source: w.data_source,
            default_size: w.default_size,
            is_active: true,
          },
        });
        idByCode.set(w.code, saved.id);
      }

      const layouts = ROLE_LAYOUTS[tenantId] || {};
      for (const [roleName, codes] of Object.entries(layouts)) {
        const widget_ids = codes.map((c) => idByCode.get(c)).filter(Boolean);
        await prisma.roleDashboard.upsert({
          where: { tenant_id_role_name: { tenant_id: tenantId, role_name: roleName } },
          create: {
            tenant_id: tenantId,
            role_name: roleName,
            widget_ids,
            layout: { columns: 4 },
          },
          update: {
            widget_ids,
            layout: { columns: 4 },
          },
        });
      }
      console.log(`Seeded ${defs.length} widgets & ${Object.keys(layouts).length} role layouts for ${tenantId}`);
    }
  } finally {
    await close();
  }
}

main().catch((e) => {
  console.error('Dashboard seed failed:', e);
  process.exit(1);
});
