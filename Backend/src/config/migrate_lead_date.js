import pool from './db.js';

export async function migrateLeadDate() {
  try {
    const [cols] = await pool.query("SHOW COLUMNS FROM leads LIKE 'lead_date'");
    if (cols.length === 0) {
      await pool.query('ALTER TABLE leads ADD COLUMN lead_date DATE NULL AFTER source_details');
    }
    await pool.query('UPDATE leads SET lead_date = DATE(created_at) WHERE lead_date IS NULL');
    console.log('✅ leads.lead_date column verified and backfilled in MySQL!');
  } catch (err) {
    console.error('❌ Error updating leads schema for lead_date:', err.message);
    throw err;
  }
}

if (process.argv[1]?.includes('migrate_lead_date')) {
  migrateLeadDate()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}
