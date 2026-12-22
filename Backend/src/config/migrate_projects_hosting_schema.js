import pool from './db.js';

export async function migrateProjectsHostingSchema() {
  const conn = await pool.getConnection();
  try {
    // 1. Add category column to projects table if missing
    const [pCols] = await conn.query('DESCRIBE projects');
    const existingCols = pCols.map((c) => c.Field);

    if (!existingCols.includes('source_quotation_id')) {
      await conn.query('ALTER TABLE projects ADD COLUMN source_quotation_id CHAR(36) NULL UNIQUE AFTER client_id');
    }

    // Payments can be recorded against an issued invoice before the 40% kickoff
    // payment creates its project. Keep the invoice as the source until then.
    const [paymentCols] = await conn.query('DESCRIBE payments');
    if (paymentCols.some((c) => c.Field === 'project_id' && c.Null === 'NO')) {
      await conn.query('ALTER TABLE payments MODIFY COLUMN project_id CHAR(36) NULL');
    }

    if (!existingCols.includes('category')) {
      await conn.query(
        "ALTER TABLE projects ADD COLUMN category VARCHAR(100) NOT NULL DEFAULT 'Website / Web App' AFTER title"
      );
      console.log('✅ Added category column to projects table.');
    }

    const [quotationCols] = await conn.query('DESCRIBE quotations');
    if (!quotationCols.some((c) => c.Field === 'invoice_date')) {
      await conn.query('ALTER TABLE quotations ADD COLUMN invoice_date DATE NULL AFTER invoice_number');
    }
    const quotationColumnDefinitions = [
      ['invoice_category', "VARCHAR(40) NOT NULL DEFAULT 'Project'"],
      ['domain_hosting_record_id', 'CHAR(36) NULL'],
      ['invoice_details', 'JSON NULL']
    ];
    for (const [column, definition] of quotationColumnDefinitions) {
      if (!quotationCols.some((c) => c.Field === column)) {
        await conn.query(`ALTER TABLE quotations ADD COLUMN ${column} ${definition}`);
      }
    }
    await conn.query(
      'UPDATE quotations SET invoice_date = quotation_date WHERE invoice_number IS NOT NULL AND invoice_date IS NULL'
    );

    // 2. Create project_subprojects table (e.g. Website, Enterprise ERP, Mobile App under one Main Project contract)
    await conn.query(`
      CREATE TABLE IF NOT EXISTS project_subprojects (
        id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        project_id CHAR(36) NOT NULL,
        client_id CHAR(36) NOT NULL,
        title VARCHAR(180) NOT NULL,
        category VARCHAR(100) NOT NULL DEFAULT 'Website',
        status ENUM('Planning', 'In Progress', 'Testing & Review', 'Completed', 'On Hold', 'Cancelled') NOT NULL DEFAULT 'Planning',
        progress_percent TINYINT UNSIGNED NOT NULL DEFAULT 0,
        cost DECIMAL(12, 2) NULL DEFAULT 0.00,
        start_date DATE NULL,
        deadline DATE NULL,
        description TEXT NULL,
        created_by CHAR(36) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_psp_project (project_id),
        INDEX idx_psp_client (client_id),
        INDEX idx_psp_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('✅ Verified project_subprojects table.');

    // 2b. Create project_modules table for tracking individual deliverables/modules inside a Sub-Project or direct Project
    await conn.query(`
      CREATE TABLE IF NOT EXISTS project_modules (
        id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        project_id CHAR(36) NOT NULL,
        sub_project_id CHAR(36) NULL,
        client_id CHAR(36) NOT NULL,
        module_name VARCHAR(180) NOT NULL,
        category VARCHAR(100) NOT NULL DEFAULT 'Website',
        status ENUM('Planning', 'In Progress', 'Testing & Review', 'Completed', 'On Hold', 'Cancelled') NOT NULL DEFAULT 'Planning',
        progress_percent TINYINT UNSIGNED NOT NULL DEFAULT 0,
        assigned_to VARCHAR(150) NULL,
        start_date DATE NULL,
        deadline DATE NULL,
        completed_at DATE NULL,
        cost DECIMAL(12, 2) NULL DEFAULT 0.00,
        description TEXT NULL,
        created_by CHAR(36) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_pm_project (project_id),
        INDEX idx_pm_sub_project (sub_project_id),
        INDEX idx_pm_client (client_id),
        INDEX idx_pm_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    const [pmCols] = await conn.query('DESCRIBE project_modules');
    const existingPmCols = pmCols.map((c) => c.Field);
    if (!existingPmCols.includes('sub_project_id')) {
      await conn.query(
        'ALTER TABLE project_modules ADD COLUMN sub_project_id CHAR(36) NULL AFTER project_id, ADD INDEX idx_pm_sub_project (sub_project_id)'
      );
      console.log('✅ Added sub_project_id column to project_modules table.');
    }
    console.log('✅ Verified project_modules table.');

    // 3. Create domain_hosting_records table for yearly Domain & Hosting tracking + 1-month maintenance reminders
    await conn.query(`
      CREATE TABLE IF NOT EXISTS domain_hosting_records (
        id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        client_id CHAR(36) NOT NULL,
        project_id CHAR(36) NULL,
        record_type ENUM('Domain', 'Hosting', 'Domain + Hosting', 'SSL / Email / Server') NOT NULL DEFAULT 'Domain + Hosting',
        domain_name VARCHAR(255) NOT NULL,
        domain_ownership ENUM('Hertzsoft Managed', 'Client Owned') NOT NULL DEFAULT 'Hertzsoft Managed',
        hosting_ownership ENUM('Hertzsoft Managed', 'Client Owned') NOT NULL DEFAULT 'Hertzsoft Managed',
        domain_provider VARCHAR(120) NULL,
        hosting_provider VARCHAR(120) NULL,
        hosting_plan VARCHAR(150) NULL,
        purchase_date DATE NULL,
        domain_expiry_date DATE NULL,
        hosting_expiry_date DATE NULL,
        renewal_cycle ENUM('Yearly', '2 Years', 'Monthly', 'Custom') NOT NULL DEFAULT 'Yearly',
        domain_renewal_cost DECIMAL(10, 2) NULL DEFAULT 0.00,
        hosting_renewal_cost DECIMAL(10, 2) NULL DEFAULT 0.00,
        maintenance_charge DECIMAL(10, 2) NULL DEFAULT 0.00,
        auto_renew BOOLEAN DEFAULT FALSE,
        reminder_days_before INT NOT NULL DEFAULT 30,
        last_team_alert_at DATETIME NULL,
        last_client_notified_at DATETIME NULL,
        client_notify_channel VARCHAR(50) NULL,
        status ENUM('Active', 'Expiring Soon', 'Expired', 'Suspended', 'Cancelled') NOT NULL DEFAULT 'Active',
        notes TEXT NULL,
        created_by CHAR(36) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_dh_client (client_id),
        INDEX idx_dh_project (project_id),
        INDEX idx_dh_domain_exp (domain_expiry_date),
        INDEX idx_dh_hosting_exp (hosting_expiry_date)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('✅ Verified domain_hosting_records table.');

    // 4. Create maintenance_alert_logs table for audit trail of 30-day alerts, renewals & client notifications
    await conn.query(`
      CREATE TABLE IF NOT EXISTS maintenance_alert_logs (
        id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        record_id CHAR(36) NOT NULL,
        client_id CHAR(36) NOT NULL,
        alert_target ENUM('ERP Team', 'Client', 'System Renewal') NOT NULL DEFAULT 'ERP Team',
        channel VARCHAR(60) NOT NULL DEFAULT 'In-App',
        message TEXT NOT NULL,
        delivery_status ENUM('Logged', 'Sent', 'Failed', 'Pending') NOT NULL DEFAULT 'Logged',
        created_by CHAR(36) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_mal_record (record_id),
        INDEX idx_mal_client (client_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('✅ Verified maintenance_alert_logs table.');
  } catch (err) {
    console.error('❌ Schema Migration Error:', err.message);
    throw err;
  } finally {
    conn.release();
  }
}

if (process.argv[1]?.includes('migrate_projects_hosting_schema')) {
  migrateProjectsHostingSchema()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}
