/**
 * Seed realistic Coimbatore operational data (Exotel numbers, Electric Poles,
 * Water Tanks/Borewells, and sample Complaints across Urban & Rural org units)
 * so all 8 role dashboards display live charts, KPIs, and queues.
 *
 * Idempotent: skips if Coimbatore already has complaints or poles.
 * Run: node prisma/seed-coimbatore-sample.js
 */
require('dotenv').config();
const { makeClient } = require('./db');

async function main() {
  const { prisma, close } = makeClient({ max: 2 });
  try {
    const units = await prisma.orgUnit.findMany({
      where: { tenant_id: 'coimbatore', is_deleted: false },
      select: { id: true, branch_code: true, name: true },
    });
    const byCode = new Map(units.map((u) => [u.branch_code, u]));

    const cbeMc = byCode.get('CBE-MC');
    const mtpMu = byCode.get('MTP-MU');
    const slrTp = byCode.get('SLR-TP');
    const thekkampatti = byCode.get('KMD-VP-16');
    const dayanur = byCode.get('KMD-VP-06');
    const veerapandi = byCode.get('PNP-VP-09');

    if (!cbeMc || !thekkampatti) {
      throw new Error('Run node prisma/setup-coimbatore.js first.');
    }

    // 1. Exotel AI Voice Agent numbers
    const exotelLines = [
      { phone_number: '+914440115043', friendly_name: 'Coimbatore Corp AI Voice Agent', assigned_org_id: cbeMc.id },
      { phone_number: '+914440115434', friendly_name: 'Thekkampatti VP AI Voice Agent', assigned_org_id: thekkampatti.id },
      { phone_number: '+914254222100', friendly_name: 'Mettupalayam Municipality AI Voice Agent', assigned_org_id: mtpMu?.id ?? null },
      { phone_number: '+914222687100', friendly_name: 'Sulur Town Panchayat AI Voice Agent', assigned_org_id: slrTp?.id ?? null },
    ];
    for (const line of exotelLines) {
      await prisma.exotelPhoneNumber.upsert({
        where: { phone_number: line.phone_number },
        create: {
          phone_number: line.phone_number,
          friendly_name: line.friendly_name,
          assigned_org_id: line.assigned_org_id,
          is_active: true,
          assigned_at: new Date(),
        },
        update: {
          friendly_name: line.friendly_name,
          assigned_org_id: line.assigned_org_id,
          is_active: true,
        },
      });
    }

    // 2. Electric Poles (if none exist)
    const poleCount = await prisma.electricPole.count();
    if (poleCount === 0) {
      await prisma.electricPole.createMany({
        data: [
          { pole_number: 'TKP-001', keypad_id: '1001', org_unit_id: thekkampatti.id, latitude: 11.2412, longitude: 76.9562, landmarks: ['Anna Nagar 2nd Street'] },
          { pole_number: 'TKP-002', keypad_id: '1002', org_unit_id: thekkampatti.id, latitude: 11.2421, longitude: 76.9571, landmarks: ['Mariamman Kovil Street'] },
          { pole_number: 'TKP-003', keypad_id: '1003', org_unit_id: thekkampatti.id, latitude: 11.2430, longitude: 76.9580, landmarks: ['Pudur Main Road'] },
          { pole_number: 'CBE-101', keypad_id: '2001', org_unit_id: cbeMc.id, latitude: 11.0168, longitude: 76.9558, landmarks: ['Gandhipuram Bus Stand'] },
          { pole_number: 'CBE-102', keypad_id: '2002', org_unit_id: cbeMc.id, latitude: 11.0045, longitude: 76.9616, landmarks: ['RS Puram DB Road'] },
          { pole_number: 'MTP-051', keypad_id: '3001', org_unit_id: mtpMu?.id ?? cbeMc.id, latitude: 11.2990, longitude: 76.9350, landmarks: ['Bhavani Riverfront'] },
        ],
      });
    }

    // 3. Water Tanks & Borewells (if none exist)
    const tankCount = await prisma.waterTankBorewell.count();
    if (tankCount === 0) {
      await prisma.waterTankBorewell.createMany({
        data: [
          { name: 'Thekkampatti OHT 1', type: 'overhead_tank', org_unit_id: thekkampatti.id, latitude: 11.2415, longitude: 76.9565, capacity_liters: 60000, current_level_pct: 78, status: 'active', pump_status: 'on' },
          { name: 'Thekkampatti Borewell West', type: 'borewell_pump', org_unit_id: thekkampatti.id, latitude: 11.2428, longitude: 76.9551, capacity_liters: 25000, current_level_pct: 62, status: 'active', pump_status: 'off' },
          { name: 'Dayanur OHT Main', type: 'overhead_tank', org_unit_id: dayanur?.id ?? thekkampatti.id, latitude: 11.2250, longitude: 76.9700, capacity_liters: 50000, current_level_pct: 84, status: 'active', pump_status: 'on' },
          { name: 'RS Puram Master Reservoir', type: 'overhead_tank', org_unit_id: cbeMc.id, latitude: 11.0080, longitude: 76.9510, capacity_liters: 250000, current_level_pct: 91, status: 'active', pump_status: 'on' },
        ],
      });
    }

    // 4. Sample Complaints across last 14 days (if none exist)
    const cmpCount = await prisma.complaint.count();
    if (cmpCount === 0) {
      const now = Date.now();
      const day = 86400000;
      const samples = [
        { org_unit_id: cbeMc.id, category: 'street_lights', complaint_type: 'LED Light Out', description: 'Pole #CBE-101 LED flickering at Gandhipuram', urgency_level: 'high', status: 'pending', created_at: new Date(now - 1 * day) },
        { org_unit_id: cbeMc.id, category: 'solid_waste', complaint_type: 'Bin Overflow', description: 'Smart bin near RS Puram DB Road at 95%', urgency_level: 'critical', status: 'assigned', created_at: new Date(now - 2 * day) },
        { org_unit_id: cbeMc.id, category: 'water_supply', complaint_type: 'Pipeline Leak', description: 'Minor valve leak on Cross Cut Road', urgency_level: 'medium', status: 'resolved', created_at: new Date(now - 5 * day), resolved_at: new Date(now - 4 * day) },
        { org_unit_id: mtpMu?.id ?? cbeMc.id, category: 'street_lights', complaint_type: 'Pole Fault', description: 'Bhavani Riverfront 3 poles dark', urgency_level: 'high', status: 'in_progress', created_at: new Date(now - 2 * day) },
        { org_unit_id: slrTp?.id ?? cbeMc.id, category: 'solid_waste', complaint_type: 'Garbage Collection', description: 'Market Road morning collection delayed', urgency_level: 'medium', status: 'pending', created_at: new Date(now - 1 * day) },
        { org_unit_id: thekkampatti.id, category: 'street_lights', complaint_type: 'LED Light Out', description: 'Anna Nagar 2nd Street Pole TKP-001 out', urgency_level: 'high', status: 'pending', created_at: new Date(now - 0.5 * day) },
        { org_unit_id: thekkampatti.id, category: 'water_supply', complaint_type: 'Tank Valve Leak', description: 'OHT Tank valve dripping near school gate', urgency_level: 'critical', status: 'assigned', created_at: new Date(now - 1.5 * day) },
        { org_unit_id: thekkampatti.id, category: 'street_lights', complaint_type: 'LED Light Out', description: 'Pudur Main Road light repaired', urgency_level: 'low', status: 'resolved', created_at: new Date(now - 7 * day), resolved_at: new Date(now - 6 * day) },
        { org_unit_id: dayanur?.id ?? thekkampatti.id, category: 'water_supply', complaint_type: 'Low Pressure', description: 'Morning supply pressure low in Ward 2', urgency_level: 'medium', status: 'pending', created_at: new Date(now - 3 * day) },
        { org_unit_id: veerapandi?.id ?? cbeMc.id, category: 'street_lights', complaint_type: 'Phase Trip', description: 'Veerapandi main road phase trip', urgency_level: 'high', status: 'pending', created_at: new Date(now - 4 * day) },
      ];
      await prisma.complaint.createMany({ data: samples });
    }

    console.log('Coimbatore operational & Exotel sample data seeded.');
  } finally {
    await close();
  }
}

main().catch((e) => {
  console.error('Sample seed failed:', e);
  process.exit(1);
});
