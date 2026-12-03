import pool from './db.js';

export async function migrateCertificatesDocTypes() {
  const enumSql = `
    ALTER TABLE certificates
    MODIFY COLUMN document_type ENUM(
      'Offer Letter',
      'Internship Offer Letter',
      'Experience Letter',
      'Internship Experience Letter',
      'Appraisal Letter',
      'Employment Letter',
      'Appointment Letter',
      'Internship Certificate',
      'Course Certificate',
      'Course Completion Certificate',
      'Memo',
      'Appreciation Letter',
      'Termination Letter'
    ) NOT NULL
  `;

  try {
    await pool.query(enumSql);
    const [cols] = await pool.query("SHOW COLUMNS FROM certificates LIKE 'subject'");
    if (cols.length === 0) {
      await pool.query('ALTER TABLE certificates ADD COLUMN subject VARCHAR(255) NULL AFTER address');
    }
    const [obsCols] = await pool.query("SHOW COLUMNS FROM certificates LIKE 'observation'");
    if (obsCols.length === 0) {
      await pool.query('ALTER TABLE certificates ADD COLUMN observation TEXT NULL AFTER subject');
    }
    console.log('✅ certificates table schema updated for Memo, Appreciation Letter, and Termination Letter!');
  } catch (err) {
    console.error('❌ Error updating certificates schema:', err.message);
    throw err;
  }
}

if (process.argv[1]?.includes('migrate_certificates_doc_types')) {
  migrateCertificatesDocTypes()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}
