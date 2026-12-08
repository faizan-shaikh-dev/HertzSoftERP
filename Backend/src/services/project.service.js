import pool from '../models/db.js';
import { getDomainHostingRecords } from './domainHosting.service.js';
import { withTransaction } from '../utils/withTransaction.js';
import { numberToIndianWords } from '../utils/numberToWords.js';

// Helper: Safe insert into unified project_activities timeline
async function logProjectActivitySafe(projectId, { activity_type = 'Update', status = 'In Progress', notes, created_by = null }, db = pool) {
  try {
    await db.query(
      `INSERT INTO project_activities (id, project_id, activity_type, status, notes, created_by)
       VALUES (UUID(), ?, ?, ?, ?, ?)`,
      [projectId, activity_type, status, notes, created_by]
    );
  } catch (actErr) {
    if (db !== pool) throw actErr;
    console.error(`Failed to auto-log project activity (${activity_type}):`, actErr);
  }
}

// Helper: Insert an array of modules for a project (and optionally linked sub-project)
async function insertModulesList({
  projectId,
  subProjectId = null,
  clientId,
  modules = [],
  defaultCategory = 'Website',
  defaultStatus = 'Planning',
  defaultStartDate = null,
  defaultDeadline = null,
  userId = null,
  db = pool
}) {
  if (!Array.isArray(modules) || modules.length === 0) return 0;
  let insertedCount = 0;

  for (const mod of modules) {
    const modName = mod?.module_name ? String(mod.module_name).trim() : '';
    if (!modName) continue;
    const modStatus = mod.status || defaultStatus || 'Planning';
    const modProgress =
      mod.progress_percent !== undefined
        ? Math.min(100, Math.max(0, Number(mod.progress_percent)))
        : modStatus === 'Completed'
        ? 100
        : 0;
    const cleanModStart = mod.start_date && String(mod.start_date).trim() !== '' ? mod.start_date : defaultStartDate;
    const cleanModDeadline = mod.deadline && String(mod.deadline).trim() !== '' ? mod.deadline : defaultDeadline;
    const completedAt = modStatus === 'Completed' ? new Date().toISOString().slice(0, 10) : null;

    await db.query(
      `INSERT INTO project_modules
        (id, project_id, sub_project_id, client_id, module_name, category, status, progress_percent, assigned_to, start_date, deadline, completed_at, cost, description, created_by)
       VALUES (UUID(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        projectId,
        subProjectId || mod.sub_project_id || null,
        clientId,
        modName,
        mod.category || defaultCategory || 'Website',
        modStatus,
        modProgress,
        mod.assigned_to || null,
        cleanModStart || null,
        cleanModDeadline || null,
        completedAt,
        Number(mod.cost || 0),
        mod.description || null,
        userId
      ]
    );
    insertedCount++;
  }
  return insertedCount;
}

// Helper: Group sub_projects and project_modules onto project list cleanly
function attachHierarchyToProjects(projects, subRows = [], modRows = []) {
  const modsByProject = new Map();
  const modsBySubProject = new Map();

  for (const mod of modRows) {
    if (!modsByProject.has(mod.project_id)) modsByProject.set(mod.project_id, []);
    modsByProject.get(mod.project_id).push(mod);

    if (mod.sub_project_id) {
      if (!modsBySubProject.has(mod.sub_project_id)) modsBySubProject.set(mod.sub_project_id, []);
      modsBySubProject.get(mod.sub_project_id).push(mod);
    }
  }

  const subsByProject = new Map();
  for (const sub of subRows) {
    const subMods = modsBySubProject.get(sub.id) || [];
    const completedMods = subMods.filter((m) => m.status === 'Completed').length;
    const avgProgress =
      subMods.length > 0
        ? Math.round(subMods.reduce((sum, m) => sum + Number(m.progress_percent || 0), 0) / subMods.length)
        : Number(sub.progress_percent || 0);

    const enrichedSub = {
      ...sub,
      modules: subMods,
      module_count: subMods.length,
      completed_module_count: completedMods,
      computed_progress: sub.status === 'Completed' ? 100 : avgProgress
    };
    if (!subsByProject.has(sub.project_id)) subsByProject.set(sub.project_id, []);
    subsByProject.get(sub.project_id).push(enrichedSub);
  }

  return projects.map((p) => {
    const subs = subsByProject.get(p.id) || [];
    const mods = modsByProject.get(p.id) || [];
    const directMods = mods.filter((m) => !m.sub_project_id);

    return {
      ...p,
      sub_projects: subs,
      sub_project_count: subs.length,
      completed_sub_project_count: subs.filter((s) => s.status === 'Completed').length,
      modules: mods,
      direct_modules: directMods,
      module_count: mods.length,
      completed_module_count: mods.filter((m) => m.status === 'Completed').length
    };
  });
}

// Helper: Resolve real clients.id whether caller passes clients.id or leads.id
async function resolveRealClientId(idOrLeadId) {
  let [rows] = await pool.query('SELECT id FROM clients WHERE id = ?', [idOrLeadId]);
  if (rows.length === 0) {
    [rows] = await pool.query('SELECT id FROM clients WHERE converted_from_lead_id = ?', [idOrLeadId]);
  }
  return rows[0]?.id || null;
}

// ==================== CLIENT SERVICES ====================

// 1. Create a new Client
export const createClient = async (clientData, userId) => {
  const {
    name,
    company_name = null,
    phone = null,
    email = null,
    website = null,
    billing_address = null,
    internal_notes = null
  } = clientData;

  const normalized_phone = phone ? phone.replace(/\D/g, '') : null;

  await pool.query(
    `INSERT INTO clients 
      (name, company_name, phone, normalized_phone, email, website, billing_address, internal_notes, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [name, company_name, phone, normalized_phone, email, website, billing_address, internal_notes, userId]
  );

  const [row] = await pool.query('SELECT * FROM clients ORDER BY created_at DESC LIMIT 1');
  return row[0];
};

// 2. Get All Clients (with origin lead details, project/sub-project/module/domain counts for auto-fill)
export const getClients = async ({ search }) => {
  let query = `
    SELECT c.*,
           l.lead_number,
           l.service_interest,
           l.requirement AS lead_requirement,
           l.estimated_budget AS lead_estimated_budget,
           l.expected_decision_date AS lead_expected_decision_date,
           l.website AS lead_website,
           l.domain_available,
           l.hosting_available,
           l.city AS lead_city,
           (SELECT dh.domain_name FROM domain_hosting_records dh WHERE dh.client_id = c.id ORDER BY dh.created_at DESC LIMIT 1) AS latest_domain,
           (SELECT COUNT(*) FROM projects p WHERE p.client_id = c.id) AS project_count,
           (SELECT COUNT(*) FROM project_subprojects ps WHERE ps.client_id = c.id) AS sub_project_count,
           (SELECT COUNT(*) FROM project_modules pm WHERE pm.client_id = c.id) AS module_count,
           (SELECT COUNT(*) FROM domain_hosting_records dh WHERE dh.client_id = c.id) AS hosting_count
    FROM clients c
    LEFT JOIN leads l ON c.converted_from_lead_id = l.id
    WHERE c.archived_at IS NULL
  `;
  const params = [];

  if (search) {
    query += ' AND (c.name LIKE ? OR c.company_name LIKE ? OR c.phone LIKE ? OR c.email LIKE ?)';
    const searchVal = `%${search}%`;
    params.push(searchVal, searchVal, searchVal, searchVal);
  }

  query += ' ORDER BY c.created_at DESC';
  const [rows] = await pool.query(query, params);
  return rows;
};

// 3. Get Single Client with their Projects, Modules, Domain/Hosting, Payments & Full Analytics
export const getClientById = async (id) => {
  // Try finding by Client ID first; fallback to converted_from_lead_id
  let [clientRows] = await pool.query('SELECT * FROM clients WHERE id = ?', [id]);
  if (clientRows.length === 0) {
    [clientRows] = await pool.query('SELECT * FROM clients WHERE converted_from_lead_id = ?', [id]);
  }
  if (clientRows.length === 0) {
    const error = new Error('Client not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const client = clientRows[0];
  const clientId = client.id;

  // 1. Fetch client's projects
  const [projects] = await pool.query(
    `SELECT p.*, 
            COALESCE(SUM(pm.amount_paid), 0) AS total_paid,
            (p.total_cost - COALESCE(SUM(pm.amount_paid), 0)) AS due_balance
     FROM projects p
     LEFT JOIN payments pm ON p.id = pm.project_id
     WHERE p.client_id = ?
     GROUP BY p.id
     ORDER BY p.created_at DESC`,
    [clientId]
  );

  // Attach sub-projects and individual project_modules to each project
  const [allSubProjects] = await pool.query(
    'SELECT * FROM project_subprojects WHERE client_id = ? ORDER BY created_at ASC',
    [clientId]
  );
  const [allModules] = await pool.query(
    'SELECT * FROM project_modules WHERE client_id = ? ORDER BY created_at ASC',
    [clientId]
  );
  client.projects = attachHierarchyToProjects(projects, allSubProjects, allModules);

  // Fetch client's yearly domain & hosting records
  client.hosting_domains = await getDomainHostingRecords({ client_id: clientId });

  // 2. Fetch client's recorded payments
  const [payments] = await pool.query(
    `SELECT pm.*, 
            p.title AS project_title,
            u.full_name AS recorded_by_name
     FROM payments pm
     LEFT JOIN projects p ON pm.project_id = p.id
     LEFT JOIN users u ON pm.recorded_by = u.id
     WHERE pm.client_id = ?
     ORDER BY pm.payment_date DESC, pm.created_at DESC`,
    [clientId]
  );
  client.payments = payments;

  // 3. Fetch converted Lead info & Follow-ups if available
  if (client.converted_from_lead_id) {
    const [leadRows] = await pool.query(
      `SELECT l.*, u.full_name AS assigned_to_name
       FROM leads l
       LEFT JOIN users u ON l.assigned_to = u.id
       WHERE l.id = ?`,
      [client.converted_from_lead_id]
    );
    if (leadRows.length > 0) {
      client.lead = leadRows[0];
      const [followUps] = await pool.query(
        `SELECT fu.*, u.full_name AS created_by_name
         FROM follow_ups fu
         LEFT JOIN users u ON fu.created_by = u.id
        WHERE fu.lead_id = ?
        ORDER BY fu.follow_up_at DESC, fu.created_at DESC`,
        [client.converted_from_lead_id]
      );
      client.lead.follow_ups = followUps;
    }
  }

  // 4. Compute comprehensive analytics
  const totalContractValue = projects.reduce((sum, p) => sum + Number(p.total_cost || 0), 0);
  const totalPaid = payments.reduce((sum, pm) => sum + Number(pm.amount_paid || 0), 0);
  const totalDue = Math.max(0, totalContractValue - totalPaid);
  const collectionPercentage = totalContractValue > 0 ? Math.min(100, Math.round((totalPaid / totalContractValue) * 100)) : 0;
  
  const totalProjects = projects.length;
  const completedProjects = projects.filter(p => p.status === 'Completed').length;
  const inProgressProjects = projects.filter(p => p.status === 'In Progress' || p.status === 'Planning').length;
  const completionPercentage = totalProjects > 0 ? Math.round((completedProjects / totalProjects) * 100) : 0;

  client.analytics = {
    total_contract_value: totalContractValue,
    total_paid: totalPaid,
    total_due: totalDue,
    collection_percentage: collectionPercentage,
    total_projects: totalProjects,
    completed_projects: completedProjects,
    in_progress_projects: inProgressProjects,
    completion_percentage: completionPercentage,
    total_sub_projects: allSubProjects.length,
    total_modules: allModules.length,
    completed_modules: allModules.filter((m) => m.status === 'Completed').length,
    total_domains_hosting: client.hosting_domains.length,
    expiring_hosting_count: client.hosting_domains.filter((h) => h.needs_maintenance_alert).length
  };

  return client;
};


// ==================== PROJECT SERVICES ====================

// 4. Create a Project (with category, optional sub_projects & individual modules)
export const createProject = async (projectData, userId) => {
  const {
    client_id,
    title,
    category = 'Website / Web App',
    description = null,
    total_cost = 0.00,
    status = 'Not Started',
    start_date = null,
    deadline = null,
    sub_projects = [],
    modules = []
  } = projectData;

  const resolvedClientId = (await resolveRealClientId(client_id)) || client_id;
  const cleanStartDate = start_date && String(start_date).trim() !== '' ? start_date : null;
  const cleanDeadline = deadline && String(deadline).trim() !== '' ? deadline : null;

  const validSubProjects = Array.isArray(sub_projects)
    ? sub_projects.filter((sp) => sp?.title && String(sp.title).trim() !== '')
    : [];
  const subCostSum = validSubProjects.reduce((sum, sp) => sum + Number(sp.cost || 0), 0);
  const resolvedTotalCost = Number(total_cost || 0) > 0 ? Number(total_cost) : subCostSum;

  const projectId = await withTransaction(async (connection) => {
    const [projectIdRows] = await connection.query('SELECT UUID() AS id');
    const createdProjectId = projectIdRows[0].id;

    await connection.query(
      `INSERT INTO projects
        (id, client_id, title, category, description, total_cost, status, start_date, deadline, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [createdProjectId, resolvedClientId, title, category || 'Website / Web App', description, resolvedTotalCost, status, cleanStartDate, cleanDeadline, userId]
    );

    // Insert Sub-Projects (+ any nested modules inside them)
    let createdSubCount = 0;
    let createdModCount = 0;

    for (const sp of validSubProjects) {
      const spTitle = String(sp.title).trim();
      const spStatus = sp.status || status || 'Planning';
      const spProgress =
        sp.progress_percent !== undefined
          ? Math.min(100, Math.max(0, Number(sp.progress_percent)))
          : spStatus === 'Completed'
          ? 100
          : 0;
      const spStart = sp.start_date && String(sp.start_date).trim() !== '' ? sp.start_date : cleanStartDate;
      const spDeadline = sp.deadline && String(sp.deadline).trim() !== '' ? sp.deadline : cleanDeadline;

      const [subProjectIdRows] = await connection.query('SELECT UUID() AS id');
      const subProjectId = subProjectIdRows[0].id;
      await connection.query(
        `INSERT INTO project_subprojects
          (id, project_id, client_id, title, category, status, progress_percent, cost, start_date, deadline, description, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          subProjectId,
          createdProjectId,
          resolvedClientId,
          spTitle,
          sp.category || category || 'Website',
          spStatus,
          spProgress,
          Number(sp.cost || 0),
          spStart || null,
          spDeadline || null,
          sp.description || null,
          userId
        ]
      );
      createdSubCount++;

      if (Array.isArray(sp.modules) && sp.modules.length > 0) {
        createdModCount += await insertModulesList({
          projectId: createdProjectId,
          subProjectId,
          clientId: resolvedClientId,
          modules: sp.modules,
          defaultCategory: sp.category || category || 'Website',
          defaultStatus: spStatus,
          defaultStartDate: spStart,
          defaultDeadline: spDeadline,
          userId,
          db: connection
        });
      }
    }

    // Insert direct/flat modules if provided
    if (Array.isArray(modules) && modules.length > 0) {
      createdModCount += await insertModulesList({
        projectId: createdProjectId,
        subProjectId: null,
        clientId: resolvedClientId,
        modules,
        defaultCategory: category || 'Website',
        defaultStatus: status || 'Planning',
        defaultStartDate: cleanStartDate,
        defaultDeadline: cleanDeadline,
        userId,
        db: connection
      });
    }

    const initNote =
      createdSubCount > 0
        ? `Project established with ${createdSubCount} sub-project(s)${createdModCount > 0 ? ` and ${createdModCount} module(s)` : ''}.`
        : createdModCount > 0
          ? `Project contract established with ${createdModCount} individual deliverable module(s).`
          : 'Project contract established and deliverable timeline initiated.';

    await logProjectActivitySafe(createdProjectId, {
      activity_type: 'Creation',
      status,
      notes: initNote,
      created_by: userId
    }, connection);

    return createdProjectId;
  });

  return await getProjectById(projectId);
};

// 5. Get All Projects (with Auto-Calculated Payments, Balance, Modules & Origin Lead Info)
export const getProjects = async ({ status, client_id, category, search }) => {
  let query = `
    SELECT 
      p.*,
      c.name AS client_name,
      c.company_name AS client_company,
      c.client_number,
      c.converted_from_lead_id,
      l.lead_number,
      l.name AS lead_name,
      COALESCE(SUM(pm.amount_paid), 0) AS total_paid,
      (p.total_cost - COALESCE(SUM(pm.amount_paid), 0)) AS due_balance
    FROM projects p
    JOIN clients c ON p.client_id = c.id
    LEFT JOIN leads l ON c.converted_from_lead_id = l.id
    LEFT JOIN payments pm ON p.id = pm.project_id
    WHERE 1=1
  `;
  const params = [];

  if (status && status !== 'All') {
    query += ' AND p.status = ?';
    params.push(status);
  }

  if (client_id) {
    const resolvedClientId = await resolveRealClientId(client_id);
    query += ' AND p.client_id = ?';
    params.push(resolvedClientId || client_id);
  }

  if (category && category !== 'All') {
    query += ' AND p.category = ?';
    params.push(category);
  }

  if (search) {
    query += ' AND (p.title LIKE ? OR p.category LIKE ? OR c.name LIKE ? OR c.company_name LIKE ? OR l.name LIKE ?)';
    const searchVal = `%${search}%`;
    params.push(searchVal, searchVal, searchVal, searchVal, searchVal);
  }

  query += ' GROUP BY p.id, c.name, c.company_name, c.client_number, c.converted_from_lead_id, l.lead_number, l.name ORDER BY p.created_at DESC';

  const [rows] = await pool.query(query, params);
  if (rows.length === 0) return rows;

  // Batch fetch sub-projects, modules, and latest linked invoice number for returned projects
  const projectIds = rows.map((r) => r.id);
  const placeholders = projectIds.map(() => '?').join(',');
  const [subRows] = await pool.query(
    `SELECT * FROM project_subprojects WHERE project_id IN (${placeholders}) ORDER BY created_at ASC`,
    projectIds
  );
  const [modRows] = await pool.query(
    `SELECT * FROM project_modules WHERE project_id IN (${placeholders}) ORDER BY created_at ASC`,
    projectIds
  );
  const [invRows] = await pool.query(
    `SELECT project_id, invoice_number FROM quotations
     WHERE project_id IN (${placeholders}) AND invoice_number IS NOT NULL
     ORDER BY created_at DESC`,
    projectIds
  );
  const latestInvoiceByProj = new Map();
  for (const inv of invRows) {
    if (!latestInvoiceByProj.has(inv.project_id)) {
      latestInvoiceByProj.set(inv.project_id, inv.invoice_number);
    }
  }

  return attachHierarchyToProjects(
    rows.map((p) => ({
      ...p,
      latest_invoice_number: latestInvoiceByProj.get(p.id) || null
    })),
    subRows,
    modRows
  );
};

// 6. Get Single Project with Origin Lead, Client Details, Modules, Domain/Hosting, Activities & Payment History
export const getProjectById = async (id) => {
  const [projectRows] = await pool.query(
    `SELECT 
      p.*,
      c.name AS client_name,
      c.company_name AS client_company,
      c.phone AS client_phone,
      c.email AS client_email,
      c.billing_address AS client_address,
      c.client_number,
      c.converted_from_lead_id,
      l.id AS origin_lead_id,
      l.lead_number AS origin_lead_number,
      l.name AS origin_lead_name,
      l.service_interest AS origin_lead_inquiry,
      l.status AS origin_lead_status,
      l.created_at AS origin_lead_created_at,
      COALESCE(SUM(pm.amount_paid), 0) AS total_paid,
      (p.total_cost - COALESCE(SUM(pm.amount_paid), 0)) AS due_balance
    FROM projects p
    JOIN clients c ON p.client_id = c.id
    LEFT JOIN leads l ON c.converted_from_lead_id = l.id
    LEFT JOIN payments pm ON p.id = pm.project_id
    WHERE p.id = ?
    GROUP BY 
      p.id, c.name, c.company_name, c.phone, c.email, c.billing_address, 
      c.client_number, c.converted_from_lead_id,
      l.id, l.lead_number, l.name, l.service_interest, l.status, l.created_at`,
    [id]
  );

  if (projectRows.length === 0) {
    const error = new Error('Project not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const baseProject = projectRows[0];

  // Fetch all sub-projects & individual modules/deliverables for this project
  const [subProjects] = await pool.query(
    'SELECT * FROM project_subprojects WHERE project_id = ? ORDER BY created_at ASC',
    [id]
  );
  const [modules] = await pool.query(
    'SELECT * FROM project_modules WHERE project_id = ? ORDER BY created_at ASC',
    [id]
  );
  const [project] = attachHierarchyToProjects([baseProject], subProjects, modules);

  // Fetch linked domain/hosting records (either tied to this project or this client)
  const clientHosting = await getDomainHostingRecords({ client_id: project.client_id });
  project.hosting_domains = clientHosting.filter(
    (h) => !h.project_id || h.project_id === project.id
  );

  // Fetch all payment installments for this project with user info
  const [payments] = await pool.query(
    `SELECT pm.*, u.full_name AS recorded_by_name 
     FROM payments pm 
     LEFT JOIN users u ON pm.recorded_by = u.id 
     WHERE pm.project_id = ? 
     ORDER BY pm.payment_date DESC, pm.created_at DESC`,
    [id]
  );

  project.payment_history = payments;

  // Fetch activity timeline for this project
  const [activities] = await pool.query(
    `SELECT pa.*, u.full_name AS created_by_name
     FROM project_activities pa
     LEFT JOIN users u ON pa.created_by = u.id
     WHERE pa.project_id = ?
     ORDER BY pa.activity_date DESC, pa.created_at DESC`,
    [id]
  );

  project.activities = activities;
  return project;
};

// Build the project-wise account statement from the source estimates, issued
// invoices and payments. The statement is a read-only document snapshot.
export const getProjectAccountStatement = async (id) => {
  const project = await getProjectById(id);
  const [quotations] = await pool.query(
    `SELECT id, quotation_number, version, title, status, quotation_date, invoice_date,
            invoice_number, total_amount, payment_milestones
     FROM quotations
     WHERE project_id = ?
     ORDER BY quotation_date ASC, created_at ASC`,
    [id]
  );

  const invoiceNumbers = quotations.map((q) => q.invoice_number).filter(Boolean);
  let payments = [];
  if (invoiceNumbers.length > 0) {
    const placeholders = invoiceNumbers.map(() => '?').join(', ');
    const [paymentRows] = await pool.query(
      `SELECT receipt_number, invoice_number, amount_paid, payment_date, payment_method,
              transaction_reference, notes
       FROM payments
       WHERE project_id = ? OR invoice_number IN (${placeholders})
       ORDER BY payment_date ASC, created_at ASC`,
      [id, ...invoiceNumbers]
    );
    payments = paymentRows;
  } else {
    const [paymentRows] = await pool.query(
      `SELECT receipt_number, invoice_number, amount_paid, payment_date, payment_method,
              transaction_reference, notes
       FROM payments WHERE project_id = ? ORDER BY payment_date ASC, created_at ASC`,
      [id]
    );
    payments = paymentRows;
  }

  const toDateKey = (value) => {
    if (!value) return null;
    if (value instanceof Date) {
      return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
    }
    return String(value).slice(0, 10);
  };
  const transactions = [];
  for (const quote of quotations) {
    if (quote.status !== 'Draft' || quote.invoice_number) {
      transactions.push({
        date: toDateKey(quote.quotation_date),
        priority: 0,
        type: 'estimate',
        particulars: 'Estimate issued',
        document_reference: quote.quotation_number,
        payment_method: null,
        sender_details: null,
        transaction_reference: null,
        debit: 0,
        credit: 0,
        balance: 0
      });
    }
    if (quote.invoice_number) {
      transactions.push({
        date: toDateKey(quote.invoice_date || quote.quotation_date),
        priority: 1,
        type: 'invoice',
        particulars: `Invoice issued${quote.version > 1 ? ` (Estimate v${quote.version})` : ''}`,
        document_reference: quote.invoice_number,
        payment_method: null,
        sender_details: quote.title,
        transaction_reference: null,
        debit: Number(quote.total_amount || 0),
        credit: 0,
        balance: 0
      });
    }
  }
  for (const payment of payments) {
    transactions.push({
      date: toDateKey(payment.payment_date),
      priority: 2,
      type: 'payment',
      particulars: 'Payment received',
      document_reference: payment.receipt_number || null,
      payment_method: payment.payment_method || null,
      sender_details: project.client_email || project.client_name,
      transaction_reference: payment.transaction_reference || payment.notes || null,
      debit: 0,
      credit: Number(payment.amount_paid || 0),
      balance: 0,
      invoice_number: payment.invoice_number || null
    });
    if (payment.receipt_number) {
      transactions.push({
        date: toDateKey(payment.payment_date),
        priority: 3,
        type: 'receipt',
        particulars: 'Receipt issued',
        document_reference: payment.receipt_number,
        payment_method: null,
        sender_details: null,
        transaction_reference: null,
        debit: 0,
        credit: 0,
        balance: 0
      });
    }
  }
  transactions.sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.priority - b.priority);

  let runningBalance = 0;
  for (const transaction of transactions) {
    runningBalance += transaction.debit - transaction.credit;
    transaction.balance = Math.round(runningBalance * 100) / 100;
  }

  const totalInvoiced = quotations.reduce((sum, q) => sum + (q.invoice_number ? Number(q.total_amount || 0) : 0), 0);
  const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount_paid || 0), 0);
  const paymentsByInvoice = new Map();
  const paymentsByMode = new Map();
  for (const payment of payments) {
    const amount = Number(payment.amount_paid || 0);
    if (payment.invoice_number) {
      const current = paymentsByInvoice.get(payment.invoice_number) || { amount: 0, receipts: [] };
      current.amount += amount;
      if (payment.receipt_number) current.receipts.push(payment.receipt_number);
      paymentsByInvoice.set(payment.invoice_number, current);
    }
    const mode = payment.payment_method || 'Other';
    paymentsByMode.set(mode, (paymentsByMode.get(mode) || 0) + amount);
  }

  const reconciliation = quotations.filter((q) => q.invoice_number).map((q) => {
    const paid = paymentsByInvoice.get(q.invoice_number) || { amount: 0, receipts: [] };
    const due = Math.max(0, Number(q.total_amount || 0) - paid.amount);
    return {
      invoice_number: q.invoice_number,
      invoice_date: toDateKey(q.invoice_date || q.quotation_date),
      invoice_amount: Number(q.total_amount || 0),
      payment_references: payments.filter((p) => p.invoice_number === q.invoice_number).map((p) => p.receipt_number).filter(Boolean),
      receipt_numbers: paid.receipts,
      status: due <= 0 ? 'Paid' : paid.amount > 0 ? 'Part Paid' : 'Unpaid',
      outstanding: due
    };
  });

  const statementDate = new Date();
  const statementDateKey = toDateKey(statementDate);
  const activityDates = transactions.map((t) => t.date).filter(Boolean).sort();
  const paymentMilestones = quotations.find((q) => q.invoice_number)?.payment_milestones || [];
  let milestones = paymentMilestones;
  if (typeof milestones === 'string') {
    try { milestones = JSON.parse(milestones); } catch { milestones = []; }
  }
  const paymentTerms = Array.isArray(milestones) && milestones.length
    ? milestones.map((m) => `${Number(m.percent) || 0}%`).join(' - ')
    : 'As agreed';
  const fyStartYear = statementDate.getMonth() >= 3 ? statementDate.getFullYear() : statementDate.getFullYear() - 1;
  const fyCode = String(fyStartYear).slice(-2);

  return {
    statement_number: `HST${fyCode}-${String(project.id).replace(/-/g, '').slice(0, 6).toUpperCase()}`,
    statement_date: statementDateKey,
    period_start: activityDates[0] || toDateKey(project.start_date),
    period_end: activityDates[activityDates.length - 1] || statementDateKey,
    client: {
      id: project.client_id,
      name: project.client_name,
      company_name: project.client_company,
      phone: project.client_phone,
      email: project.client_email,
      billing_address: project.client_billing_address
    },
    project: {
      id: project.id,
      title: project.title,
      category: project.category,
      start_date: toDateKey(project.start_date),
      total_cost: Number(project.total_cost || 0),
      payment_terms: paymentTerms
    },
    summary: {
      project_value: Number(project.total_cost || 0),
      total_invoiced: totalInvoiced,
      unbilled_amount: Math.max(0, Number(project.total_cost || 0) - totalInvoiced),
      payment_received: totalPaid,
      outstanding: Math.max(0, totalInvoiced - totalPaid),
      remaining_project_amount: Math.max(0, Number(project.total_cost || 0) - totalPaid)
    },
    transactions,
    reconciliation,
    payment_modes: Array.from(paymentsByMode.entries()).map(([mode, amount]) => ({
      mode,
      amount: Math.round(amount * 100) / 100,
      share_percent: totalPaid > 0 ? Math.round((amount / totalPaid) * 10000) / 100 : 0
    })),
    closing: {
      outstanding: Math.max(0, totalInvoiced - totalPaid),
      payment_status: totalInvoiced > 0 && totalPaid >= totalInvoiced ? 'Fully Paid' : totalPaid > 0 ? 'Part Paid' : 'Unpaid',
      amount_received_in_words: numberToIndianWords(totalPaid)
    }
  };
};

// 7. Update Project
export const updateProject = async (id, updateData, userId = null) => {
  const fields = [];
  const values = [];
  const ignoredKeys = new Set([
    'id',
    'created_at',
    'client_id',
    'payment_history',
    'activities',
    'sub_projects',
    'sub_project_count',
    'completed_sub_project_count',
    'modules',
    'direct_modules',
    'hosting_domains',
    'status_note',
    'module_count',
    'completed_module_count'
  ]);

  for (const [key, val] of Object.entries(updateData)) {
    if (!ignoredKeys.has(key)) {
      const cleanVal = (key === 'start_date' || key === 'deadline') && val === '' ? null : val;
      fields.push(`${key} = ?`);
      values.push(cleanVal);
    }
  }

  await withTransaction(async (connection) => {
    if (fields.length > 0) {
      values.push(id);
      await connection.query(`UPDATE projects SET ${fields.join(', ')} WHERE id = ?`, values);
    }

    // Keep status history in step with the project status.
    if (updateData.status) {
      await connection.query(
        `INSERT INTO project_activities
          (id, project_id, activity_type, status, notes, created_by)
         VALUES (UUID(), ?, 'Status Update', ?, ?, ?)`,
        [id, updateData.status, updateData.status_note || `Project status progressed to ${updateData.status}.`, userId]
      );
    }
  });

  return await getProjectById(id);
};

// 8. Delete Project
export const deleteProject = async (id) => {
  await withTransaction(async (connection) => {
    const [projects] = await connection.query('SELECT id FROM projects WHERE id = ? FOR UPDATE', [id]);
    if (projects.length === 0) {
      const error = new Error('Project not found');
      error.statusCode = 404;
      error.code = 'NOT_FOUND';
      throw error;
    }

    await connection.query('DELETE FROM project_modules WHERE project_id = ?', [id]);
    await connection.query('DELETE FROM project_subprojects WHERE project_id = ?', [id]);
    await connection.query('DELETE FROM projects WHERE id = ?', [id]);
  });
  return { message: 'Project deleted successfully' };
};

// ==================== SUB-PROJECTS SERVICES ====================

export const getProjectSubProjects = async (projectId) => {
  const [subs] = await pool.query(
    'SELECT * FROM project_subprojects WHERE project_id = ? ORDER BY created_at ASC',
    [projectId]
  );
  const [mods] = await pool.query(
    'SELECT * FROM project_modules WHERE project_id = ? ORDER BY created_at ASC',
    [projectId]
  );
  const enriched = attachHierarchyToProjects([{ id: projectId }], subs, mods)[0];
  return enriched.sub_projects || [];
};

export const addProjectSubProject = async (projectId, subData, userId = null) => {
  const [projRows] = await pool.query('SELECT id, client_id, title FROM projects WHERE id = ?', [projectId]);
  if (projRows.length === 0) {
    const err = new Error('Project not found');
    err.statusCode = 404;
    err.code = 'NOT_FOUND';
    throw err;
  }
  const project = projRows[0];

  const {
    title,
    category = 'Website',
    status = 'Planning',
    progress_percent,
    cost = 0,
    start_date = null,
    deadline = null,
    description = null,
    modules = []
  } = subData;

  const spTitle = String(title).trim();
  const progress =
    progress_percent !== undefined
      ? Math.min(100, Math.max(0, Number(progress_percent)))
      : status === 'Completed'
      ? 100
      : 0;
  const cleanStart = start_date && String(start_date).trim() !== '' ? start_date : null;
  const cleanDeadline = deadline && String(deadline).trim() !== '' ? deadline : null;

  let createdSub;
  await withTransaction(async (connection) => {
  await connection.query(
    `INSERT INTO project_subprojects
      (id, project_id, client_id, title, category, status, progress_percent, cost, start_date, deadline, description, created_by)
     VALUES (UUID(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      project.id,
      project.client_id,
      spTitle,
      category,
      status,
      progress,
      Number(cost || 0),
      cleanStart,
      cleanDeadline,
      description || null,
      userId
    ]
  );

  const [latest] = await connection.query(
    'SELECT * FROM project_subprojects WHERE project_id = ? ORDER BY created_at DESC LIMIT 1',
    [project.id]
  );
  createdSub = latest[0];

  let addedMods = 0;
  if (Array.isArray(modules) && modules.length > 0) {
    addedMods = await insertModulesList({
      projectId: project.id,
      subProjectId: createdSub.id,
      clientId: project.client_id,
      modules,
      defaultCategory: category,
      defaultStatus: status,
      defaultStartDate: cleanStart,
      defaultDeadline: cleanDeadline,
      userId,
      db: connection
    });
  }

  await logProjectActivitySafe(project.id, {
    activity_type: 'Sub-Project Added',
    status,
    notes: `[Sub-Project: ${spTitle}] Added (${category}${Number(cost || 0) > 0 ? ` · ₹${Number(cost).toLocaleString('en-IN')}` : ''})${addedMods > 0 ? ` with ${addedMods} module(s)` : ''}.`,
    created_by: userId
  }, connection);
  });

  const allSubs = await getProjectSubProjects(project.id);
  return allSubs.find((s) => s.id === createdSub.id) || createdSub;
};

export const updateProjectSubProject = async (subProjectId, updateData, userId = null) => {
  const [existingRows] = await pool.query('SELECT * FROM project_subprojects WHERE id = ?', [subProjectId]);
  if (existingRows.length === 0) {
    const err = new Error('Sub-project not found');
    err.statusCode = 404;
    err.code = 'NOT_FOUND';
    throw err;
  }
  const existing = existingRows[0];

  const allowed = ['title', 'category', 'status', 'progress_percent', 'cost', 'start_date', 'deadline', 'description'];
  const payload = { ...updateData };
  if (payload.status === 'Completed' && payload.progress_percent === undefined) {
    payload.progress_percent = 100;
  }

  const fields = [];
  const values = [];
  for (const key of allowed) {
    if (payload[key] !== undefined) {
      let val = payload[key];
      if (key === 'title') val = String(val).trim();
      if (['start_date', 'deadline'].includes(key) && val === '') val = null;
      if (key === 'progress_percent') val = Math.min(100, Math.max(0, Number(val || 0)));
      if (key === 'cost') val = Number(val || 0);
      fields.push(`${key} = ?`);
      values.push(val);
    }
  }

  await withTransaction(async (connection) => {
  if (fields.length > 0) {
    values.push(subProjectId);
    await connection.query(`UPDATE project_subprojects SET ${fields.join(', ')} WHERE id = ?`, values);
  }

  const subTitle = payload.title ? String(payload.title).trim() : existing.title;
  if (payload.status && payload.status !== existing.status) {
    await logProjectActivitySafe(existing.project_id, {
      activity_type: 'Sub-Project Update',
      status: payload.status,
      notes: `[Sub-Project: ${subTitle}] Stage moved to ${payload.status}.`,
      created_by: userId
    }, connection);
  }
  });

  const allSubs = await getProjectSubProjects(existing.project_id);
  return allSubs.find((s) => s.id === subProjectId) || existing;
};

export const deleteProjectSubProject = async (subProjectId, userId = null) => {
  const [existingRows] = await pool.query('SELECT * FROM project_subprojects WHERE id = ?', [subProjectId]);
  if (existingRows.length === 0) {
    const err = new Error('Sub-project not found');
    err.statusCode = 404;
    err.code = 'NOT_FOUND';
    throw err;
  }
  const existing = existingRows[0];

  await withTransaction(async (connection) => {
  await connection.query('DELETE FROM project_modules WHERE sub_project_id = ?', [subProjectId]);
  await connection.query('DELETE FROM project_subprojects WHERE id = ?', [subProjectId]);

  await logProjectActivitySafe(existing.project_id, {
    activity_type: 'Sub-Project Removed',
    status: existing.status || 'Planning',
    notes: `[Sub-Project: ${existing.title}] Removed sub-project and its modules.`,
    created_by: userId
  }, connection);
  });

  return { message: 'Sub-project deleted successfully' };
};

// ==================== PROJECT MODULES / DELIVERABLES SERVICES ====================

export const getProjectModules = async (projectId) => {
  const [rows] = await pool.query(
    'SELECT * FROM project_modules WHERE project_id = ? ORDER BY created_at ASC',
    [projectId]
  );
  return rows;
};

export const addProjectModule = async (projectId, moduleData, userId = null) => {
  const [projRows] = await pool.query('SELECT id, client_id, title FROM projects WHERE id = ?', [projectId]);
  if (projRows.length === 0) {
    const err = new Error('Project not found');
    err.statusCode = 404;
    err.code = 'NOT_FOUND';
    throw err;
  }
  const project = projRows[0];

  const {
    sub_project_id = null,
    module_name,
    category = 'Website',
    status = 'Planning',
    progress_percent,
    assigned_to = null,
    start_date = null,
    deadline = null,
    cost = 0,
    description = null
  } = moduleData;

  let subTitle = null;
  if (sub_project_id) {
    const [subRows] = await pool.query(
      'SELECT id, title FROM project_subprojects WHERE id = ? AND project_id = ?',
      [sub_project_id, project.id]
    );
    if (subRows.length === 0) {
      const err = new Error('Linked sub-project not found on this project');
      err.statusCode = 400;
      err.code = 'VALIDATION_ERROR';
      throw err;
    }
    subTitle = subRows[0].title;
  }

  const progress =
    progress_percent !== undefined
      ? Math.min(100, Math.max(0, Number(progress_percent)))
      : status === 'Completed'
      ? 100
      : 0;
  const cleanStart = start_date && String(start_date).trim() !== '' ? start_date : null;
  const cleanDeadline = deadline && String(deadline).trim() !== '' ? deadline : null;
  const completedAt = status === 'Completed' ? new Date().toISOString().slice(0, 10) : null;

  let createdModule;
  await withTransaction(async (connection) => {
  await connection.query(
    `INSERT INTO project_modules
      (id, project_id, sub_project_id, client_id, module_name, category, status, progress_percent, assigned_to, start_date, deadline, completed_at, cost, description, created_by)
     VALUES (UUID(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      project.id,
      sub_project_id || null,
      project.client_id,
      module_name.trim(),
      category,
      status,
      progress,
      assigned_to || null,
      cleanStart,
      cleanDeadline,
      completedAt,
      Number(cost || 0),
      description || null,
      userId
    ]
  );

  await logProjectActivitySafe(project.id, {
    activity_type: 'Module Added',
    status,
    notes: `${subTitle ? `[Sub-Project: ${subTitle}] ` : ''}Added module "${module_name.trim()}" (${category}).`,
    created_by: userId
  }, connection);

  const [latest] = await connection.query(
    'SELECT * FROM project_modules WHERE project_id = ? ORDER BY created_at DESC LIMIT 1',
    [project.id]
  );
  createdModule = latest[0];
  });
  return createdModule;
};

export const updateProjectModule = async (moduleId, updateData, userId = null) => {
  const [existingRows] = await pool.query('SELECT * FROM project_modules WHERE id = ?', [moduleId]);
  if (existingRows.length === 0) {
    const err = new Error('Project module not found');
    err.statusCode = 404;
    err.code = 'NOT_FOUND';
    throw err;
  }
  const existing = existingRows[0];

  const allowed = [
    'sub_project_id',
    'module_name',
    'category',
    'status',
    'progress_percent',
    'assigned_to',
    'start_date',
    'deadline',
    'completed_at',
    'cost',
    'description'
  ];

  const payload = { ...updateData };
  if (payload.status === 'Completed') {
    if (payload.progress_percent === undefined) payload.progress_percent = 100;
    if (!payload.completed_at) payload.completed_at = new Date().toISOString().slice(0, 10);
  }

  const fields = [];
  const values = [];
  for (const key of allowed) {
    if (payload[key] !== undefined) {
      let val = payload[key];
      if (['start_date', 'deadline', 'completed_at', 'sub_project_id'].includes(key) && val === '') val = null;
      if (key === 'progress_percent') val = Math.min(100, Math.max(0, Number(val || 0)));
      if (key === 'cost') val = Number(val || 0);
      fields.push(`${key} = ?`);
      values.push(val);
    }
  }

  await withTransaction(async (connection) => {
  if (fields.length > 0) {
    values.push(moduleId);
    await connection.query(`UPDATE project_modules SET ${fields.join(', ')} WHERE id = ?`, values);
  }

  if (payload.status && payload.status !== existing.status) {
    const targetSubId = payload.sub_project_id !== undefined ? payload.sub_project_id : existing.sub_project_id;
    let subPrefix = '';
    if (targetSubId) {
      const [subRows] = await connection.query('SELECT title FROM project_subprojects WHERE id = ?', [targetSubId]);
      if (subRows[0]?.title) subPrefix = `[Sub-Project: ${subRows[0].title}] `;
    }
    await logProjectActivitySafe(existing.project_id, {
      activity_type: 'Module Update',
      status: payload.status,
      notes: `${subPrefix}Module "${payload.module_name || existing.module_name}" updated to ${payload.status} (${payload.progress_percent ?? existing.progress_percent}%).`,
      created_by: userId
    }, connection);
  }
  });

  const [updated] = await pool.query('SELECT * FROM project_modules WHERE id = ?', [moduleId]);
  return updated[0];
};

export const deleteProjectModule = async (moduleId) => {
  const [res] = await pool.query('DELETE FROM project_modules WHERE id = ?', [moduleId]);
  if (res.affectedRows === 0) {
    const err = new Error('Project module not found');
    err.statusCode = 404;
    err.code = 'NOT_FOUND';
    throw err;
  }
  return { message: 'Project module deleted successfully' };
};

// ==================== PROJECT ACTIVITIES / TIMELINE SERVICES ====================

// 9. Create Project Activity / Remark
export const createProjectActivity = async (projectId, activityData, userId) => {
  const {
    status,
    notes,
    activity_type = 'Update',
    activity_date = null,
    update_project_status = true
  } = activityData;

  const actDate = activity_date ? new Date(activity_date) : new Date();
  return withTransaction(async (connection) => {
    const [projectCheck] = await connection.query(
      'SELECT id, status FROM projects WHERE id = ? FOR UPDATE',
      [projectId]
    );
    if (projectCheck.length === 0) {
      const error = new Error('Project not found');
      error.statusCode = 404;
      error.code = 'NOT_FOUND';
      throw error;
    }

    const effectiveStatus = status || projectCheck[0].status;
    await connection.query(
      `INSERT INTO project_activities
        (id, project_id, activity_type, status, notes, activity_date, created_by)
       VALUES (UUID(), ?, ?, ?, ?, ?, ?)`,
      [projectId, activity_type, effectiveStatus, notes || null, actDate, userId]
    );

    if (update_project_status && status && status !== projectCheck[0].status) {
      await connection.query('UPDATE projects SET status = ? WHERE id = ?', [status, projectId]);
    }

    const [latestRows] = await connection.query(
      `SELECT pa.*, u.full_name AS created_by_name
       FROM project_activities pa
       LEFT JOIN users u ON pa.created_by = u.id
       WHERE pa.project_id = ?
       ORDER BY pa.created_at DESC LIMIT 1`,
      [projectId]
    );
    return latestRows[0];
  });
};

// 10. Get Project Activities
export const getProjectActivities = async (projectId) => {
  const [rows] = await pool.query(
    `SELECT pa.*, u.full_name AS created_by_name
     FROM project_activities pa
     LEFT JOIN users u ON pa.created_by = u.id
     WHERE pa.project_id = ?
     ORDER BY pa.activity_date DESC, pa.created_at DESC`,
    [projectId]
  );
  return rows;
};

// 11. Delete Project Activity
export const deleteProjectActivity = async (activityId) => {
  const [res] = await pool.query('DELETE FROM project_activities WHERE id = ?', [activityId]);
  if (res.affectedRows === 0) {
    const error = new Error('Project activity record not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }
  return { message: 'Project activity deleted successfully' };
};

