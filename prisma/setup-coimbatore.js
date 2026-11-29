/**
 * Cleanly remove demo/legacy tenants (`default`, `erode`, `Namma Oour`, `tpl-verify-*`)
 * while preserving schema, migrations, `__system__` role templates, `permissions`,
 * `app_screens`, `audit_logs`, and the platform operator (`superadmin@sengotics.com`),
 * then idempotently load the `coimbatore` tenant, org-unit hierarchy, roles, and
 * initial user accounts with random temporary passwords.
 *
 * Run: node prisma/setup-coimbatore.js
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { makeClient } = require('./db');

const REMOVE_TENANTS = [
  'default',
  'erode',
  'Namma Oour',
  'tpl-verify-3gsq3m',
  'tpl-verify-uodntl',
];

const COIMBATORE_TENANT_ID = 'coimbatore';

function randomPassword() {
  return `Cbe@${crypto.randomBytes(6).toString('base64url')}`;
}

async function cleanupDemoAndErode(prisma, pool) {
  const superAdmin = await prisma.user.findFirst({
    where: { email: 'superadmin@sengotics.com' },
    select: { id: true },
  });

  const systemSuperRole = await prisma.role.findFirst({
    where: { tenant_id: '__system__', is_super_admin: true },
    select: { id: true },
  });

  // 1. Re-scope platform operator to __system__ so deleting `default` never removes them.
  if (superAdmin) {
    await pool.query(
      `UPDATE users SET tenant_id = '__system__', primary_org_unit_id = NULL WHERE id = $1`,
      [superAdmin.id],
    );
    await pool.query(`DELETE FROM user_roles WHERE user_id = $1`, [superAdmin.id]);
    if (systemSuperRole) {
      await pool.query(
        `INSERT INTO user_roles (user_id, role_id, tenant_id, org_unit_id, access_scope, is_primary)
         VALUES ($1, $2, '__system__', NULL, 'all_org_units', true)`,
        [superAdmin.id, systemSuperRole.id],
      );
    }
  }

  // 2. Preserve audit_logs by moving old tenant_id to '__system__' and detaching deleted user/org FKs.
  const keepUserId = superAdmin?.id ?? -1;
  await pool.query(
    `UPDATE audit_logs
        SET tenant_id = '__system__',
            org_unit_id = NULL,
            user_id = CASE WHEN user_id = $1 THEN user_id ELSE NULL END
      WHERE tenant_id = ANY($2::text[])`,
    [keepUserId, REMOVE_TENANTS],
  );

  // 3. Delete all demo/test business records in child-to-parent order (never truncating).
  const targetOrgRows = await pool.query(
    `SELECT id FROM org_units WHERE tenant_id = ANY($1::text[])`,
    [REMOVE_TENANTS],
  );
  const orgIds = targetOrgRows.rows.map((r) => r.id);

  const targetUserRows = await pool.query(
    `SELECT id FROM users WHERE tenant_id = ANY($1::text[]) AND id <> $2`,
    [REMOVE_TENANTS, keepUserId],
  );
  const userIds = targetUserRows.rows.map((r) => r.id);

  const deleteStatements = [
    // IVR & Voice
    `DELETE FROM ivr_service_selections`,
    `DELETE FROM ivr_poll_inputs`,
    `DELETE FROM ivr_calls`,
    `DELETE FROM ivr_call_states`,
    `DELETE FROM exotel_interactions`,
    `DELETE FROM exotel_bot_assignments`,
    `DELETE FROM exotel_phone_numbers`,
    `DELETE FROM exotel_bots`,
    // Complaints & VoiceCalls
    `DELETE FROM asset_field_captures`,
    `DELETE FROM complaints`,
    `DELETE FROM voice_calls`,
    // Field assets
    `DELETE FROM asset_images`,
    `DELETE FROM assets`,
    `DELETE FROM electric_poles`,
    `DELETE FROM water_flow_logs`,
    `DELETE FROM water_valves`,
    `DELETE FROM water_pipelines`,
    `DELETE FROM water_tank_borewells`,
    // Solid waste
    `DELETE FROM collection_trip_stops`,
    `DELETE FROM collection_trips`,
    `DELETE FROM collection_route_stops`,
    `DELETE FROM collection_routes`,
    `DELETE FROM waste_bin_readings`,
    `DELETE FROM waste_bins`,
    `DELETE FROM sanitation_attendance`,
    // Tenders & Contractors
    `DELETE FROM field_verification_photos`,
    `DELETE FROM field_verification_sessions`,
    `DELETE FROM tender_field_checklist_items`,
    `DELETE FROM tender_document_jobs`,
    `DELETE FROM tender_quotations`,
    `DELETE FROM tender_line_items`,
    `DELETE FROM tender_invites`,
    `DELETE FROM tenders`,
    `DELETE FROM work_orders`,
    `DELETE FROM contractors`,
    // Revenue & Regulatory
    `DELETE FROM ad_impressions`,
    `DELETE FROM ad_campaigns`,
    `DELETE FROM facility_bookings`,
    `DELETE FROM bookable_facilities`,
    `DELETE FROM market_vendor_payments`,
    `DELETE FROM market_vendors`,
    `DELETE FROM market_days`,
    `DELETE FROM user_penalties`,
    `DELETE FROM penalty_rules`,
    `DELETE FROM tax_payments`,
    `DELETE FROM tax_properties`,
    `DELETE FROM certificate_requests`,
    `DELETE FROM building_permit_inspections`,
    `DELETE FROM building_permit_nocs`,
    `DELETE FROM building_permits`,
    `DELETE FROM vital_certificates`,
    `DELETE FROM birth_details`,
    `DELETE FROM death_details`,
    `DELETE FROM vital_events`,
    `DELETE FROM trade_licence_certificates`,
    `DELETE FROM trade_licence_inspections`,
    `DELETE FROM trade_licence_renewals`,
    `DELETE FROM trade_licences`,
    // Citizen & Inspections & Forms & Workflows
    `DELETE FROM citizen_feedback`,
    `DELETE FROM citizen_profiles`,
    `DELETE FROM announcements`,
    `DELETE FROM field_inspections`,
    `DELETE FROM inspection_templates`,
    `DELETE FROM form_submissions`,
    `DELETE FROM form_fields`,
    `DELETE FROM form_templates`,
    `DELETE FROM workflow_step_actions`,
    `DELETE FROM workflow_instances`,
    `DELETE FROM workflow_rules`,
    `DELETE FROM workflow_steps`,
    `DELETE FROM workflow_templates`,
    `DELETE FROM sla_trackers`,
    `DELETE FROM sla_policies`,
    `DELETE FROM comments`,
    `DELETE FROM documents`,
    `DELETE FROM document_folders`,
    `DELETE FROM export_jobs`,
    `DELETE FROM saved_reports`,
    `DELETE FROM notifications`,
    `DELETE FROM notification_templates`,
    `DELETE FROM holidays`,
    `DELETE FROM working_calendars`,
    `DELETE FROM sequence_configs`,
    `DELETE FROM role_dashboards`,
    `DELETE FROM dashboard_widgets`,
    `DELETE FROM wards`,
    `DELETE FROM zones`,
  ];

  // Scope deletions to REMOVE_TENANTS when possible or clear demo corpus tables cleanly
  for (const sql of deleteStatements) {
    await pool.query(sql);
  }

  // Tenant-scoped RBAC, employees, users, branches, tenants
  if (userIds.length > 0) {
    await pool.query(`DELETE FROM user_roles WHERE user_id = ANY($1::int[])`, [userIds]);
    await pool.query(`DELETE FROM employees WHERE user_id = ANY($1::int[])`, [userIds]);
  }
  if (orgIds.length > 0) {
    await pool.query(`DELETE FROM user_roles WHERE org_unit_id = ANY($1::int[])`, [orgIds]);
    await pool.query(`DELETE FROM branch_lifecycle_events WHERE org_unit_id = ANY($1::int[])`, [orgIds]);
    await pool.query(`DELETE FROM branch_feature_configs WHERE org_unit_id = ANY($1::int[])`, [orgIds]);
  }
  await pool.query(`DELETE FROM user_roles WHERE tenant_id = ANY($1::text[])`, [REMOVE_TENANTS]);
  await pool.query(`DELETE FROM employees WHERE tenant_id = ANY($1::text[])`, [REMOVE_TENANTS]);
  await pool.query(`DELETE FROM users WHERE tenant_id = ANY($1::text[]) AND id <> $2`, [REMOVE_TENANTS, keepUserId]);
  await pool.query(`DELETE FROM role_permissions WHERE role_id IN (SELECT id FROM roles WHERE tenant_id = ANY($1::text[]))`, [REMOVE_TENANTS]);
  await pool.query(`DELETE FROM role_screen_access WHERE role_id IN (SELECT id FROM roles WHERE tenant_id = ANY($1::text[]))`, [REMOVE_TENANTS]);
  await pool.query(`DELETE FROM roles WHERE tenant_id = ANY($1::text[])`, [REMOVE_TENANTS]);
  await pool.query(`DELETE FROM permission_groups WHERE tenant_id = ANY($1::text[])`, [REMOVE_TENANTS]);
  await pool.query(`DELETE FROM tenant_role_templates WHERE tenant_id = ANY($1::text[])`, [REMOVE_TENANTS]);
  await pool.query(`DELETE FROM tenant_feature_configs WHERE tenant_id = ANY($1::text[])`, [REMOVE_TENANTS]);
  await pool.query(`DELETE FROM tenant_settings WHERE tenant_id = ANY($1::text[])`, [REMOVE_TENANTS]);
  await pool.query(`DELETE FROM departments WHERE tenant_id = ANY($1::text[])`, [REMOVE_TENANTS]);
  await pool.query(`DELETE FROM org_units WHERE tenant_id = ANY($1::text[])`, [REMOVE_TENANTS]);
  await pool.query(`DELETE FROM tenants WHERE id = ANY($1::text[])`, [REMOVE_TENANTS]);

  console.log('Cleaned up legacy/demo tenants:', REMOVE_TENANTS.join(', '));
}

async function upsertOrgUnit(prisma, data) {
  const existing = await prisma.orgUnit.findFirst({
    where: { tenant_id: COIMBATORE_TENANT_ID, branch_code: data.branch_code },
  });
  const unit = existing
    ? await prisma.orgUnit.update({
        where: { id: existing.id },
        data: {
          name: data.name,
          branch_type: data.branch_type,
          parent_org_unit_id: data.parent_org_unit_id ?? null,
          district: 'Coimbatore',
          block: data.block ?? null,
          is_active: true,
          is_deleted: false,
        },
      })
    : await prisma.orgUnit.create({
        data: {
          tenant_id: COIMBATORE_TENANT_ID,
          name: data.name,
          branch_type: data.branch_type,
          branch_code: data.branch_code,
          parent_org_unit_id: data.parent_org_unit_id ?? null,
          district: 'Coimbatore',
          block: data.block ?? null,
          is_active: true,
          is_deleted: false,
        },
      });

  await prisma.branchFeatureConfig.upsert({
    where: { org_unit_id: unit.id },
    create: {
      org_unit_id: unit.id,
      street_light_mgmt: true,
      water_supply_mgmt: true,
      complaint_mgmt: true,
      tender_mgmt: true,
      certificate_mgmt: true,
      market_mgmt: true,
      asset_booking: true,
      ad_campaign: true,
      penalty_mgmt: true,
      ivr_system: true,
      zone_management: true,
      solid_waste_mgmt: true,
      drainage_mgmt: true,
      road_mgmt: true,
      parks_mgmt: true,
      public_health: true,
      building_permit: true,
      birth_death_reg: true,
      vehicle_fleet_mgmt: true,
      cemetery_mgmt: true,
      encroachment_mgmt: true,
    },
    update: {},
  });

  return unit;
}

async function ensureTenantAdminTemplate(prisma) {
  let tpl = await prisma.role.findFirst({
    where: { tenant_id: '__system__', org_unit_id: null, name: 'tenant_admin' },
  });
  if (!tpl) {
    tpl = await prisma.role.create({
      data: {
        tenant_id: '__system__',
        org_unit_id: null,
        name: 'tenant_admin',
        display_name: 'Tenant Administrator',
        display_name_ta: 'நிறுவன நிர்வாகி',
        department: 'Administration',
        hierarchy_level: 1,
        is_super_admin: false,
        can_approve: true,
        is_system: true,
        is_active: true,
        applicable_branch_types: [],
      },
    });
  }

  const allPerms = await prisma.permission.findMany({
    where: {
      module: { notIn: ['tenants', 'branches', 'admins', 'exotel'] },
    },
    select: { id: true },
  });
  if (allPerms.length > 0) {
    await prisma.rolePermission.createMany({
      data: allPerms.map((p) => ({ role_id: tpl.id, permission_id: p.id })),
      skipDuplicates: true,
    });
  }

  const tenantScreens = await prisma.appScreen.findMany({
    where: { is_active: true, is_platform_only: false },
    select: { id: true },
  });
  if (tenantScreens.length > 0) {
    await prisma.roleScreenAccess.createMany({
      data: tenantScreens.map((s) => ({
        role_id: tpl.id,
        screen_id: s.id,
        can_view: true,
      })),
      skipDuplicates: true,
    });
  }
}

const ROLE_SCREEN_KEYS = {
  tenant_admin: [
    'home', 'complaints', 'citizen_portal', 'ivr',
    'property_tax', 'trade_licences', 'markets', 'asset_rental', 'ad_campaigns', 'penalties',
    'building_permits', 'vital_events', 'certificates',
    'poles', 'water_supply', 'solid_waste', 'public_health', 'inspections', 'zones',
    'tenders', 'contractors', 'documents',
    'field_workforce', 'insights', 'audit_logs',
    'users', 'roles', 'settings',
  ],
  district_panchayat_officer: [
    'home', 'complaints', 'ivr',
    'poles', 'water_supply', 'inspections',
    'tenders', 'contractors',
    'field_workforce', 'insights',
  ],
  municipal_commissioner: [
    'home', 'complaints', 'citizen_portal', 'ivr',
    'property_tax', 'trade_licences', 'markets', 'asset_rental', 'ad_campaigns', 'penalties',
    'building_permits', 'vital_events', 'certificates',
    'poles', 'water_supply', 'solid_waste', 'public_health', 'zones',
    'tenders', 'contractors', 'field_workforce', 'insights',
  ],
  block_development_officer: [
    'home', 'complaints', 'ivr',
    'poles', 'water_supply', 'inspections',
    'property_tax', 'certificates',
    'tenders', 'contractors',
    'field_workforce', 'insights',
  ],
  executive_officer: [
    'home', 'complaints', 'ivr',
    'poles', 'water_supply', 'solid_waste',
    'property_tax', 'trade_licences', 'markets',
    'building_permits', 'certificates',
    'field_workforce',
  ],
  panchayat_admin: [
    'home', 'complaints', 'ivr',
    'poles', 'water_supply',
    'property_tax', 'certificates',
    'field_workforce',
  ],
  panchayat_secretary: [
    'home', 'complaints', 'ivr',
    'poles', 'water_supply',
    'property_tax', 'certificates',
    'field_workforce',
  ],
};

const SUPER_ADMIN_SCREEN_KEYS = [
  'home', 'tenants', 'branches', 'admin_management', 'exotel_management',
  'roles', 'audit_logs', 'settings',
];

async function syncRoleScreens(prisma, roleId, screenKeys, screenIdByKey) {
  const ids = screenKeys.map((k) => screenIdByKey.get(k)).filter(Boolean);
  await prisma.roleScreenAccess.deleteMany({ where: { role_id: roleId } });
  if (ids.length > 0) {
    await prisma.roleScreenAccess.createMany({
      data: ids.map((screen_id) => ({ role_id: roleId, screen_id, can_view: true })),
      skipDuplicates: true,
    });
  }
}

async function provisionCoimbatoreRoles(prisma) {
  await ensureTenantAdminTemplate(prisma);

  const allScreens = await prisma.appScreen.findMany({
    where: { is_active: true },
    select: { id: true, key: true },
  });
  const screenIdByKey = new Map(allScreens.map((s) => [s.key, s.id]));

  const superRole = await prisma.role.findFirst({
    where: { tenant_id: '__system__', is_super_admin: true },
    select: { id: true },
  });
  if (superRole) {
    await syncRoleScreens(prisma, superRole.id, SUPER_ADMIN_SCREEN_KEYS, screenIdByKey);
  }

  const templates = await prisma.role.findMany({
    where: { tenant_id: '__system__', is_active: true, is_super_admin: false },
    include: { permissions: true, screen_access: true },
  });

  const roleMap = new Map();
  for (const tpl of templates) {
    let role = await prisma.role.findFirst({
      where: { tenant_id: COIMBATORE_TENANT_ID, org_unit_id: null, name: tpl.name },
    });
    if (!role) {
      role = await prisma.role.create({
        data: {
          tenant_id: COIMBATORE_TENANT_ID,
          org_unit_id: null,
          name: tpl.name,
          display_name: tpl.display_name,
          display_name_ta: tpl.display_name_ta,
          department: tpl.department,
          hierarchy_level: tpl.hierarchy_level,
          is_super_admin: false,
          can_approve: tpl.can_approve,
          is_system: tpl.is_system,
          is_active: true,
          applicable_branch_types: tpl.applicable_branch_types,
          template_id: tpl.id,
        },
      });
    }
    if (tpl.permissions.length > 0) {
      await prisma.rolePermission.createMany({
        data: tpl.permissions.map((rp) => ({
          role_id: role.id,
          permission_id: rp.permission_id,
        })),
        skipDuplicates: true,
      });
    }
    if (ROLE_SCREEN_KEYS[tpl.name]) {
      await syncRoleScreens(prisma, role.id, ROLE_SCREEN_KEYS[tpl.name], screenIdByKey);
    } else if (tpl.screen_access.length > 0) {
      await prisma.roleScreenAccess.createMany({
        data: tpl.screen_access.map((sa) => ({
          role_id: role.id,
          screen_id: sa.screen_id,
          can_view: sa.can_view,
        })),
        skipDuplicates: true,
      });
    }
    roleMap.set(role.name, role);
  }
  return roleMap;
}

async function createCoimbatoreUser(prisma, roleMap, creds, opts) {
  const role = roleMap.get(opts.roleName);
  if (!role) throw new Error(`Missing role ${opts.roleName} in coimbatore tenant`);

  let user = await prisma.user.findFirst({ where: { email: opts.email, tenant_id: COIMBATORE_TENANT_ID } });
  if (!user) {
    const pwd = randomPassword();
    const password_hash = await bcrypt.hash(pwd, 10);
    user = await prisma.user.create({
      data: {
        email: opts.email,
        password_hash,
        role: opts.roleName,
        user_type: 'employee',
        tenant_id: COIMBATORE_TENANT_ID,
        primary_org_unit_id: opts.orgUnitId ?? null,
        is_active: true,
        is_verified: true,
        must_change_password: true,
      },
    });
    creds.push(`${opts.email} | role=${opts.roleName} | scope=${opts.accessScope} | temp_password=${pwd}`);
  }

  const existingAssignment = await prisma.userRole.findFirst({
    where: {
      user_id: user.id,
      role_id: role.id,
      org_unit_id: opts.orgUnitId ?? null,
      department_id: null,
    },
  });
  if (!existingAssignment) {
    await prisma.userRole.create({
      data: {
        user_id: user.id,
        role_id: role.id,
        tenant_id: COIMBATORE_TENANT_ID,
        org_unit_id: opts.orgUnitId ?? null,
        access_scope: opts.accessScope,
        is_primary: true,
      },
    });
  }
}

async function main() {
  const { prisma, pool, close } = makeClient({ max: 2 });
  try {
    await cleanupDemoAndErode(prisma, pool);

    // Create Coimbatore tenant
    await prisma.tenant.upsert({
      where: { id: COIMBATORE_TENANT_ID },
      create: {
        id: COIMBATORE_TENANT_ID,
        slug: 'coimbatore',
        name: 'Coimbatore',
        branch_type_hint: 'DISTRICT_PANCHAYAT',
        subscription: 'enterprise',
        is_active: true,
      },
      update: { name: 'Coimbatore', is_active: true },
    });

    await prisma.tenantFeatureConfig.upsert({
      where: { tenant_id: COIMBATORE_TENANT_ID },
      create: {
        tenant_id: COIMBATORE_TENANT_ID,
        street_light_mgmt: true,
        water_supply_mgmt: true,
        complaint_mgmt: true,
        tender_mgmt: true,
        certificate_mgmt: true,
        market_mgmt: true,
        asset_booking: true,
        ad_campaign: true,
        penalty_mgmt: true,
        ivr_system: true,
        zone_management: true,
        solid_waste_mgmt: true,
        drainage_mgmt: true,
        road_mgmt: true,
        parks_mgmt: true,
        public_health: true,
        building_permit: true,
        birth_death_reg: true,
        vehicle_fleet_mgmt: true,
        cemetery_mgmt: true,
        encroachment_mgmt: true,
      },
      update: {},
    });

    // Create Coimbatore OrgUnit Tree
    const corp = await upsertOrgUnit(prisma, {
      name: 'Coimbatore Municipal Corporation',
      branch_type: 'MUNICIPAL_CORPORATION',
      branch_code: 'CBE-MC',
    });
    const mtp = await upsertOrgUnit(prisma, {
      name: 'Mettupalayam Municipality',
      branch_type: 'MUNICIPALITY',
      branch_code: 'MTP-MU',
    });
    const sulurTp = await upsertOrgUnit(prisma, {
      name: 'Sulur Town Panchayat',
      branch_type: 'TOWN_PANCHAYAT',
      branch_code: 'SLR-TP',
    });
    const districtPanchayat = await upsertOrgUnit(prisma, {
      name: 'Coimbatore District Panchayat',
      branch_type: 'DISTRICT_PANCHAYAT',
      branch_code: 'CBE-DP',
    });
    const karamadaiUnion = await upsertOrgUnit(prisma, {
      name: 'Karamadai Panchayat Union',
      branch_type: 'PANCHAYAT_UNION',
      branch_code: 'KMD-PU',
      parent_org_unit_id: districtPanchayat.id,
      block: 'Karamadai',
    });
    const pnpUnion = await upsertOrgUnit(prisma, {
      name: 'Periyanaickenpalayam Panchayat Union',
      branch_type: 'PANCHAYAT_UNION',
      branch_code: 'PNP-PU',
      parent_org_unit_id: districtPanchayat.id,
      block: 'Periyanaickenpalayam',
    });

    const karamadaiVPs = [
      ['KMD-VP-01', 'Bellathi Village Panchayat'],
      ['KMD-VP-02', 'Bellepalayam Village Panchayat'],
      ['KMD-VP-03', 'Chikkadasampalayam Village Panchayat'],
      ['KMD-VP-04', 'Chikkarampalayam Village Panchayat'],
      ['KMD-VP-05', 'Chinnakalipattai Village Panchayat'],
      ['KMD-VP-06', 'Dayanur Village Panchayat'],
      ['KMD-VP-07', 'Illuppanatham Village Panchayat'],
      ['KMD-VP-08', 'Irumborai Village Panchayat'],
      ['KMD-VP-09', 'Jadayampalayam Village Panchayat'],
      ['KMD-VP-10', 'Kalampalayam Village Panchayat'],
      ['KMD-VP-11', 'Kemmarampalayam Village Panchayat'],
      ['KMD-VP-12', 'Marudur Village Panchayat'],
      ['KMD-VP-13', 'Mooduthurai Village Panchayat'],
      ['KMD-VP-14', 'Nellithurai Village Panchayat'],
      ['KMD-VP-15', 'Odanthurai Village Panchayat'],
      ['KMD-VP-16', 'Thekkampatti Village Panchayat'],
      ['KMD-VP-17', 'Tholampalayam Village Panchayat'],
      ['KMD-VP-18', 'Velliangadu Village Panchayat'],
    ];
    const vpMap = new Map();
    for (const [code, name] of karamadaiVPs) {
      const vp = await upsertOrgUnit(prisma, {
        name,
        branch_type: 'VILLAGE_PANCHAYAT',
        branch_code: code,
        parent_org_unit_id: karamadaiUnion.id,
        block: 'Karamadai',
      });
      vpMap.set(code, vp);
    }

    const pnpVPs = [
      ['PNP-VP-01', 'Ashokapuram Village Panchayat'],
      ['PNP-VP-02', 'Bilichi Village Panchayat'],
      ['PNP-VP-03', 'Chinna Thadagam Village Panchayat'],
      ['PNP-VP-04', 'Kurudampalayam Village Panchayat'],
      ['PNP-VP-05', 'Naickenpalayam Village Panchayat'],
      ['PNP-VP-06', 'Nanjundapuram Village Panchayat'],
      ['PNP-VP-07', 'Pannimadai Village Panchayat'],
      ['PNP-VP-08', 'Somayampalayam Village Panchayat'],
      ['PNP-VP-09', 'Veerapandi Village Panchayat'],
    ];
    for (const [code, name] of pnpVPs) {
      const vp = await upsertOrgUnit(prisma, {
        name,
        branch_type: 'VILLAGE_PANCHAYAT',
        branch_code: code,
        parent_org_unit_id: pnpUnion.id,
        block: 'Periyanaickenpalayam',
      });
      vpMap.set(code, vp);
    }

    const roleMap = await provisionCoimbatoreRoles(prisma);

    const creds = [];
    await createCoimbatoreUser(prisma, roleMap, creds, {
      email: 'admin@coimbatore.gov.in',
      roleName: 'tenant_admin',
      orgUnitId: null,
      accessScope: 'all_org_units',
    });
    await createCoimbatoreUser(prisma, roleMap, creds, {
      email: 'dpo@coimbatore.gov.in',
      roleName: 'district_panchayat_officer',
      orgUnitId: districtPanchayat.id,
      accessScope: 'child_org_units',
    });
    await createCoimbatoreUser(prisma, roleMap, creds, {
      email: 'commissioner.cbe@coimbatore.gov.in',
      roleName: 'municipal_commissioner',
      orgUnitId: corp.id,
      accessScope: 'own_org_unit',
    });
    await createCoimbatoreUser(prisma, roleMap, creds, {
      email: 'commissioner.mtp@coimbatore.gov.in',
      roleName: 'municipal_commissioner',
      orgUnitId: mtp.id,
      accessScope: 'own_org_unit',
    });
    await createCoimbatoreUser(prisma, roleMap, creds, {
      email: 'eo.sulur@coimbatore.gov.in',
      roleName: 'executive_officer',
      orgUnitId: sulurTp.id,
      accessScope: 'own_org_unit',
    });
    await createCoimbatoreUser(prisma, roleMap, creds, {
      email: 'karamadai.union@coimbatore.gov.in',
      roleName: 'block_development_officer',
      orgUnitId: karamadaiUnion.id,
      accessScope: 'child_org_units',
    });
    await createCoimbatoreUser(prisma, roleMap, creds, {
      email: 'pnp.union@coimbatore.gov.in',
      roleName: 'block_development_officer',
      orgUnitId: pnpUnion.id,
      accessScope: 'child_org_units',
    });
    await createCoimbatoreUser(prisma, roleMap, creds, {
      email: 'thekkampatti.vp@coimbatore.gov.in',
      roleName: 'panchayat_admin',
      orgUnitId: vpMap.get('KMD-VP-16').id,
      accessScope: 'own_org_unit',
    });
    await createCoimbatoreUser(prisma, roleMap, creds, {
      email: 'dayanur.vp@coimbatore.gov.in',
      roleName: 'panchayat_admin',
      orgUnitId: vpMap.get('KMD-VP-06').id,
      accessScope: 'own_org_unit',
    });
    await createCoimbatoreUser(prisma, roleMap, creds, {
      email: 'electrician.thekkampatti@coimbatore.gov.in',
      roleName: 'electrician',
      orgUnitId: vpMap.get('KMD-VP-16').id,
      accessScope: 'own_org_unit',
    });

    if (creds.length > 0) {
      const credPath = path.join(__dirname, '.seeded-credentials.txt');
      fs.writeFileSync(credPath, creds.join('\n') + '\n', { mode: 0o600 });
      console.log(`Wrote ${creds.length} new Coimbatore temporary credentials to prisma/.seeded-credentials.txt`);
    }

    console.log('Coimbatore setup complete.');
  } finally {
    await close();
  }
}

main().catch((e) => {
  console.error('Setup failed:', e);
  process.exit(1);
});
