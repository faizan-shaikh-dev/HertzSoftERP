import pool from '../models/db.js';
import { generateEstimateNumber, generateInvoiceNumber } from '../utils/financeNumbering.js';
import { logAudit, getAuditLogs } from '../utils/auditLogger.js';
import { numberToIndianWords } from '../utils/numberToWords.js';
import { withTransaction } from '../utils/withTransaction.js';

export const DEFAULT_TERMS = `Estimate valid for 15 days. Third party fees (hosting, domain, app store accounts, SMS / WhatsApp / email credits, paid APIs and gateway transaction fees) are extra. Client to provide content, branding and access credentials. Additional features / scope changes will be quoted separately. Includes 30 day defect fix warranty after handover; ongoing maintenance is excluded. GST invoicing will follow applicable law. This estimate is not a tax invoice or receipt.`;

export const DEFAULT_THIRD_PARTY_COSTS = [];

export const DEFAULT_PAYMENT_MILESTONES = [
  { percent: 40, condition: 'on confirmation & kick off' },
  { percent: 40, condition: 'on UAT build / core completion' },
  { percent: 20, condition: 'before final handover' }
];

// Re-export generateEstimateNumber as generateQuotationNumber for backwards compatibility
export const generateQuotationNumber = generateEstimateNumber;

// Helper: Calculate Line Items & Quotation Totals
export const calculateTotals = (items = [], discountRate = 0, taxRate = 0, directDiscountAmount = null) => {
  let subtotal = 0;
  const processedItems = items.map((item, index) => {
    const qty = Number(item.quantity) || 1;
    const rate = Number(item.rate) || 0;
    const discPercent = Number(item.discount_percent) || 0;
    const taxPercent = Number(item.tax_percent) || 0;

    const baseAmount = qty * rate;
    const discountVal = baseAmount * (discPercent / 100);
    const netAmount = baseAmount - discountVal;
    const taxVal = netAmount * (taxPercent / 100);
    const finalAmount = netAmount + taxVal;

    subtotal += netAmount;

    return {
      description: item.description || 'Service/Product Item',
      quantity: qty,
      rate: rate,
      discount_percent: discPercent,
      tax_percent: taxPercent,
      amount: Math.round(finalAmount * 100) / 100,
      sort_order: item.sort_order !== undefined ? item.sort_order : index
    };
  });

  const discRateNum = Number(discountRate) || 0;
  let discountAmount = 0;
  if (directDiscountAmount !== null && directDiscountAmount !== undefined && directDiscountAmount !== '') {
    discountAmount = Math.round(Number(directDiscountAmount) * 100) / 100;
  } else if (discRateNum > 0) {
    discountAmount = Math.round(subtotal * (discRateNum / 100) * 100) / 100;
  }

  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const taxRateNum = Number(taxRate) || 0;
  const taxAmount = Math.round(taxableAmount * (taxRateNum / 100) * 100) / 100;

  const totalAmount = Math.round((taxableAmount + taxAmount) * 100) / 100;

  return {
    processedItems,
    subtotal: Math.round(subtotal * 100) / 100,
    discount_rate: discRateNum,
    discount_amount: discountAmount,
    tax_rate: taxRateNum,
    tax_amount: taxAmount,
    total_amount: totalAmount
  };
};

// 1. Create a New Quotation / Estimate
export const createQuotation = async (data, userId) => {
  const {
    client_id,
    project_id = null,
    title = 'Commercial Proposal & Quotation',
    quotation_date = new Date().toISOString().slice(0, 10),
    valid_until,
    timeline = '45 Days',
    project_type = 'Mobile Application',
    items = [],
    discount_rate = 0,
    discount_amount: directDiscount = null,
    tax_rate = 0,
    terms_and_conditions = DEFAULT_TERMS,
    notes = null,
    scope_modules = [],
    third_party_costs = DEFAULT_THIRD_PARTY_COSTS,
    payment_milestones = DEFAULT_PAYMENT_MILESTONES
  } = data;

  // Check if client exists
  const [clientRows] = await pool.query('SELECT id, name FROM clients WHERE id = ?', [client_id]);
  if (clientRows.length === 0) {
    const error = new Error('Client not found');
    error.statusCode = 404;
    throw error;
  }

  // Calculate validity date (default 15 days for estimate)
  let validity = valid_until;
  if (!validity) {
    const d = new Date(quotation_date);
    d.setDate(d.getDate() + 15);
    validity = d.toISOString().slice(0, 10);
  }

  // Compute Totals
  const {
    processedItems,
    subtotal,
    discount_rate: finalDiscountRate,
    discount_amount: finalDiscountAmount,
    tax_rate: finalTaxRate,
    tax_amount,
    total_amount
  } = calculateTotals(items, discount_rate, tax_rate, directDiscount);

  // Insert the quotation and its line items as one unit.
  let quotationNumber;
  let quotationId;
  await withTransaction(async (connection) => {
  quotationNumber = await generateEstimateNumber(quotation_date, connection);
  await connection.query(
    `INSERT INTO quotations 
      (quotation_number, version, client_id, project_id, title, quotation_date, valid_until, timeline, project_type, status,
       subtotal, discount_rate, discount_amount, tax_rate, tax_amount, total_amount, terms_and_conditions, notes,
       scope_modules, third_party_costs, payment_milestones, created_by)
     VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      quotationNumber,
      client_id,
      project_id || null,
      title,
      quotation_date,
      validity,
      timeline,
      project_type,
      subtotal,
      finalDiscountRate,
      finalDiscountAmount,
      finalTaxRate,
      tax_amount,
      total_amount,
      terms_and_conditions,
      notes || null,
      JSON.stringify(scope_modules || []),
      JSON.stringify(third_party_costs || []),
      JSON.stringify(payment_milestones || []),
      userId
    ]
  );

  // Retrieve the generated ID
  const [insertedRows] = await connection.query(
    'SELECT id FROM quotations WHERE quotation_number = ? AND version = 1 ORDER BY created_at DESC LIMIT 1',
    [quotationNumber]
  );
  quotationId = insertedRows[0].id;

  // Insert Line Items
  if (processedItems.length > 0) {
    const itemValues = processedItems.map((item) => [
      quotationId,
      item.description,
      item.quantity,
      item.rate,
      item.discount_percent,
      item.tax_percent,
      item.amount,
      item.sort_order
    ]);

    await connection.query(
      `INSERT INTO quotation_items 
        (quotation_id, description, quantity, rate, discount_percent, tax_percent, amount, sort_order)
       VALUES ?`,
      [itemValues]
    );
  }

  });

  // Audit Log
  await logAudit({
    actor_user_id: userId,
    action: 'CREATED',
    entity_type: 'quotation',
    entity_id: quotationNumber,
    summary: `Created new Estimate ${quotationNumber} for ${clientRows[0].name} (Total: ₹ ${total_amount.toLocaleString('en-IN')})`,
    metadata: { quotation_number: quotationNumber, total_amount, client_name: clientRows[0].name }
  });

  return getQuotationById(quotationId);
};

// 2. Get All Quotations (with filtering and joins)
export const getQuotations = async ({ client_id, project_id, status, search }) => {
  let query = `
    SELECT 
      q.*,
      c.name AS client_name,
      c.company_name AS client_company,
      c.email AS client_email,
      c.phone AS client_phone,
      p.title AS project_title,
      u.full_name AS created_by_name,
      (SELECT COUNT(*) FROM quotation_items qi WHERE qi.quotation_id = q.id) AS items_count
    FROM quotations q
    JOIN clients c ON q.client_id = c.id
    LEFT JOIN projects p ON q.project_id = p.id
    LEFT JOIN users u ON q.created_by = u.id
    WHERE 1=1
  `;
  const params = [];

  if (client_id) {
    query += ' AND q.client_id = ?';
    params.push(client_id);
  }

  if (project_id) {
    query += ' AND q.project_id = ?';
    params.push(project_id);
  }

  if (status && status !== 'All') {
    query += ' AND q.status = ?';
    params.push(status);
  }

  if (search && search.trim()) {
    const q = `%${search.trim()}%`;
    query += ' AND (q.quotation_number LIKE ? OR q.invoice_number LIKE ? OR q.title LIKE ? OR c.name LIKE ? OR c.company_name LIKE ?)';
    params.push(q, q, q, q, q);
  }

  query += ' ORDER BY q.quotation_date DESC, q.created_at DESC';

  const [rows] = await pool.query(query, params);
  return rows;
};

// 3. Get Single Quotation by ID (including all line items & versions & audit history)
export const getQuotationById = async (id) => {
  const [rows] = await pool.query(
    `SELECT 
      q.*,
      c.name AS client_name,
      c.company_name AS client_company,
      c.email AS client_email,
      c.phone AS client_phone,
      c.billing_address AS client_billing_address,
      p.title AS project_title,
      u.full_name AS created_by_name
    FROM quotations q
    JOIN clients c ON q.client_id = c.id
    LEFT JOIN projects p ON q.project_id = p.id
    LEFT JOIN users u ON q.created_by = u.id
    WHERE q.id = ?`,
    [id]
  );

  if (rows.length === 0) {
    const error = new Error('Quotation not found');
    error.statusCode = 404;
    throw error;
  }

  const quotation = rows[0];

  // Parse JSON fields safely
  try {
    quotation.scope_modules = typeof quotation.scope_modules === 'string' ? JSON.parse(quotation.scope_modules) : (quotation.scope_modules || []);
  } catch (e) { quotation.scope_modules = []; }

  try {
    quotation.third_party_costs = typeof quotation.third_party_costs === 'string' ? JSON.parse(quotation.third_party_costs) : (quotation.third_party_costs || []);
  } catch (e) { quotation.third_party_costs = []; }

  try {
    quotation.payment_milestones = typeof quotation.payment_milestones === 'string' ? JSON.parse(quotation.payment_milestones) : (quotation.payment_milestones || []);
  } catch (e) { quotation.payment_milestones = []; }

  try {
    quotation.invoice_details = typeof quotation.invoice_details === 'string'
      ? JSON.parse(quotation.invoice_details)
      : (quotation.invoice_details || {});
  } catch (e) { quotation.invoice_details = {}; }

  // Fetch Line Items
  const [items] = await pool.query(
    'SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY sort_order ASC, id ASC',
    [id]
  );
  quotation.items = items;

  // Amount in words
  quotation.amount_in_words = numberToIndianWords(quotation.total_amount);

  // Fetch Other Versions (Audit History)
  const [versionRows] = await pool.query(
    `SELECT id, quotation_number, version, status, total_amount, quotation_date, created_at 
     FROM quotations 
     WHERE quotation_number = ? 
     ORDER BY version ASC`,
    [quotation.quotation_number]
  );
  quotation.versions = versionRows;

  // Fetch Audit Logs
  quotation.audit_logs = await getAuditLogs('quotation', quotation.quotation_number);

  return quotation;
};

// 4. Update Draft Quotation (direct in-place edit during negotiations)
export const updateQuotation = async (id, data, userId) => {
  const [currentRows] = await pool.query('SELECT * FROM quotations WHERE id = ?', [id]);
  if (currentRows.length === 0) {
    const error = new Error('Quotation not found');
    error.statusCode = 404;
    throw error;
  }

  const current = currentRows[0];

  // Allow editing Draft or Sent quotations during negotiations
  if (current.status === 'Superseded') {
    const error = new Error('Cannot edit a superseded quotation. Use the "Revise" feature to create a new version.');
    error.statusCode = 400;
    throw error;
  }

  const {
    title = current.title,
    quotation_date = current.quotation_date,
    invoice_date = data.invoice_date !== undefined ? (data.invoice_date || null) : current.invoice_date,
    valid_until = data.valid_until !== undefined ? (data.valid_until || null) : current.valid_until,
    timeline = current.timeline,
    project_type = current.project_type,
    project_id = current.project_id,
    items = [],
    discount_rate = current.discount_rate,
    discount_amount: directDiscount = data.discount_amount !== undefined ? data.discount_amount : current.discount_amount,
    tax_rate = current.tax_rate,
    terms_and_conditions = current.terms_and_conditions,
    notes = current.notes,
    scope_modules = data.scope_modules !== undefined ? data.scope_modules : current.scope_modules,
    third_party_costs = data.third_party_costs !== undefined ? data.third_party_costs : current.third_party_costs,
    payment_milestones = data.payment_milestones !== undefined ? data.payment_milestones : current.payment_milestones
  } = data;

  const {
    processedItems,
    subtotal,
    discount_rate: finalDiscountRate,
    discount_amount: finalDiscountAmount,
    tax_rate: finalTaxRate,
    tax_amount,
    total_amount
  } = calculateTotals(items, discount_rate, tax_rate, directDiscount);

  // Replace quotation data and its line items atomically.
  await withTransaction(async (connection) => {
  await connection.query(
    `UPDATE quotations 
     SET title = ?, quotation_date = ?, invoice_date = ?, valid_until = ?, timeline = ?, project_type = ?, project_id = ?,
         subtotal = ?, discount_rate = ?, discount_amount = ?, tax_rate = ?, tax_amount = ?, total_amount = ?,
         terms_and_conditions = ?, notes = ?,
         scope_modules = ?, third_party_costs = ?, payment_milestones = ?
     WHERE id = ?`,
    [
      title,
      quotation_date,
      invoice_date || null,
      valid_until || null,
      timeline,
      project_type,
      project_id || null,
      subtotal,
      finalDiscountRate,
      finalDiscountAmount,
      finalTaxRate,
      tax_amount,
      total_amount,
      terms_and_conditions,
      notes || null,
      JSON.stringify(scope_modules || []),
      JSON.stringify(third_party_costs || []),
      JSON.stringify(payment_milestones || []),
      id
    ]
  );

  // Sync issued invoice total on existing payment receipts when the invoice is edited.
  if (current.invoice_number) {
    await connection.query(
      'UPDATE payments SET invoice_amount = ? WHERE invoice_number = ?',
      [total_amount, current.invoice_number]
    );
  }

  // Replace Line Items
  await connection.query('DELETE FROM quotation_items WHERE quotation_id = ?', [id]);

  if (processedItems.length > 0) {
    const itemValues = processedItems.map((item) => [
      id,
      item.description,
      item.quantity,
      item.rate,
      item.discount_percent,
      item.tax_percent,
      item.amount,
      item.sort_order
    ]);

    await connection.query(
      `INSERT INTO quotation_items 
        (quotation_id, description, quantity, rate, discount_percent, tax_percent, amount, sort_order)
       VALUES ?`,
      [itemValues]
    );
  }

  // Keep an already-created project aligned with an in-place estimate edit.
  // The invoice is represented by this quotation row, so its updated total
  // must also flow through project-based dashboard and receivable summaries.
  const linkedProjectId = current.project_id || project_id || null;
  if (linkedProjectId) {
    await connection.query(
      'UPDATE projects SET total_cost = ? WHERE id = ? AND client_id = ?',
      [total_amount, linkedProjectId, current.client_id]
    );

    let parsedScope = scope_modules || [];
    if (typeof parsedScope === 'string') {
      try { parsedScope = JSON.parse(parsedScope); } catch { parsedScope = []; }
    }
    if (Array.isArray(parsedScope)) {
      const [existingModules] = await connection.query(
        'SELECT id, module_name FROM project_modules WHERE project_id = ? AND sub_project_id IS NULL',
        [linkedProjectId]
      );
      const existingByName = new Map(
        existingModules.map((module) => [String(module.module_name || '').trim().toLowerCase(), module.id])
      );

      for (const scope of parsedScope) {
        const moduleName = String(scope?.module || '').trim();
        if (!moduleName) continue;
        const key = moduleName.toLowerCase();
        const description = String(scope?.deliverables || '').trim() || null;
        const existingId = existingByName.get(key);
        if (existingByName.has(key)) {
          // Preserve project status/progress while refreshing contracted deliverables.
          if (existingId) {
            await connection.query(
              'UPDATE project_modules SET category = ?, description = ? WHERE id = ?',
              [project_type || 'Website', description, existingId]
            );
          }
          continue;
        }

        await connection.query(
          `INSERT INTO project_modules
            (id, project_id, sub_project_id, client_id, module_name, category, status, progress_percent, start_date, cost, description, created_by)
           VALUES (UUID(), ?, NULL, ?, ?, ?, 'Planning', 0, NULL, 0, ?, ?)`,
          [linkedProjectId, current.client_id, moduleName, project_type || 'Website', description, userId || null]
        );
        existingByName.set(key, null);
      }
    }
  }
  });

  // Audit Log
  const docLabel = current.invoice_number
    ? `Updated Invoice ${current.invoice_number} (${current.quotation_number} v${current.version})`
    : `Updated Estimate ${current.quotation_number} (v${current.version})`;

  await logAudit({
    actor_user_id: userId,
    action: 'UPDATED',
    entity_type: 'quotation',
    entity_id: current.quotation_number,
    summary: `${docLabel} - New Grand Total: ₹ ${total_amount.toLocaleString('en-IN')}`,
    metadata: { invoice_number: current.invoice_number || null, old_total: current.total_amount, new_total: total_amount }
  });

  return getQuotationById(id);
};

// 5. Revise Quotation (Versioning: v1 becomes Superseded, creates v2 Draft for negotiations)
export const reviseQuotation = async (id, revisionData, userId) => {
  const current = await getQuotationById(id);

  if (current.status === 'Superseded') {
    const error = new Error('This quotation version has already been superseded by a newer version.');
    error.statusCode = 400;
    throw error;
  }

  // Supersede the previous version and create its replacement atomically.
  let newQuotationId;
  let nextVersion;
  let revisedTotal;
  let total_amount;
  await withTransaction(async (connection) => {
  await connection.query(
    "UPDATE quotations SET status = 'Superseded' WHERE id = ?",
    [id]
  );

  nextVersion = Number(current.version || 1) + 1;
  const items = revisionData.items && revisionData.items.length > 0 ? revisionData.items : current.items;
  const discountRate = revisionData.discount_rate !== undefined ? revisionData.discount_rate : current.discount_rate;
  const directDiscount = revisionData.discount_amount !== undefined ? revisionData.discount_amount : current.discount_amount;
  const taxRate = revisionData.tax_rate !== undefined ? revisionData.tax_rate : current.tax_rate;

  const {
    processedItems,
    subtotal,
    discount_rate: finalDiscountRate,
    discount_amount: finalDiscountAmount,
    tax_rate: finalTaxRate,
    tax_amount,
    total_amount: calculatedTotal
  } = calculateTotals(items, discountRate, taxRate, directDiscount);
  total_amount = calculatedTotal;
  revisedTotal = total_amount;

  const quotationDate = revisionData.quotation_date || new Date().toISOString().slice(0, 10);
  let validUntil = revisionData.valid_until;
  if (!validUntil) {
    const d = new Date(quotationDate);
    d.setDate(d.getDate() + 15);
    validUntil = d.toISOString().slice(0, 10);
  }

  const timeline = revisionData.timeline !== undefined ? revisionData.timeline : current.timeline;
  const projectType = revisionData.project_type !== undefined ? revisionData.project_type : current.project_type;
  const scopeModules = revisionData.scope_modules !== undefined ? revisionData.scope_modules : current.scope_modules;
  const thirdPartyCosts = revisionData.third_party_costs !== undefined ? revisionData.third_party_costs : current.third_party_costs;
  const paymentMilestones = revisionData.payment_milestones !== undefined ? revisionData.payment_milestones : current.payment_milestones;

  // 2. Insert New Version
  await connection.query(
    `INSERT INTO quotations 
      (quotation_number, version, parent_quotation_id, client_id, project_id, title, quotation_date, valid_until, timeline, project_type, status,
       subtotal, discount_rate, discount_amount, tax_rate, tax_amount, total_amount, terms_and_conditions, notes,
       scope_modules, third_party_costs, payment_milestones, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      current.quotation_number,
      nextVersion,
      current.id,
      revisionData.client_id || current.client_id,
      revisionData.project_id || current.project_id,
      revisionData.title || current.title,
      quotationDate,
      validUntil,
      timeline,
      projectType,
      subtotal,
      finalDiscountRate,
      finalDiscountAmount,
      finalTaxRate,
      tax_amount,
      total_amount,
      revisionData.terms_and_conditions || current.terms_and_conditions,
      revisionData.notes !== undefined ? revisionData.notes : current.notes,
      JSON.stringify(scopeModules || []),
      JSON.stringify(thirdPartyCosts || []),
      JSON.stringify(paymentMilestones || []),
      userId
    ]
  );

  // Retrieve new quotation ID
  const [newRows] = await connection.query(
    'SELECT id FROM quotations WHERE quotation_number = ? AND version = ? ORDER BY created_at DESC LIMIT 1',
    [current.quotation_number, nextVersion]
  );
  newQuotationId = newRows[0].id;

  // Insert Line Items for new version
  if (processedItems.length > 0) {
    const itemValues = processedItems.map((item) => [
      newQuotationId,
      item.description,
      item.quantity,
      item.rate,
      item.discount_percent,
      item.tax_percent,
      item.amount,
      item.sort_order
    ]);

    await connection.query(
      `INSERT INTO quotation_items 
        (quotation_id, description, quantity, rate, discount_percent, tax_percent, amount, sort_order)
       VALUES ?`,
      [itemValues]
    );
  }
  });

  // Audit Log
  await logAudit({
    actor_user_id: userId,
    action: 'REVISED',
    entity_type: 'quotation',
    entity_id: current.quotation_number,
    summary: `Negotiation Revision: Estimate ${current.quotation_number} revised to version ${nextVersion} (₹ ${current.total_amount?.toLocaleString('en-IN')} ➔ ₹ ${total_amount.toLocaleString('en-IN')})`,
    metadata: { version: nextVersion, old_total: current.total_amount, new_total: revisedTotal }
  });

  return getQuotationById(newQuotationId);
};

// 6. Convert Estimate to Official Tax Invoice (Generates HIN26001 and sets status to Accepted)
export const convertToInvoice = async (id, userId) => {
  let quotation;
  let invoiceNumber;
  await withTransaction(async (connection) => {
    const [rows] = await connection.query(
      'SELECT id, quotation_number, quotation_date, total_amount, invoice_number, status FROM quotations WHERE id = ? FOR UPDATE',
      [id]
    );
    if (rows.length === 0) {
      const error = new Error('Quotation not found');
      error.statusCode = 404;
      error.code = 'NOT_FOUND';
      throw error;
    }

    quotation = rows[0];
    if (quotation.invoice_number) return;

    invoiceNumber = await generateInvoiceNumber(quotation.quotation_date, connection);
    await connection.query(
      `UPDATE quotations
       SET invoice_number = ?, invoice_date = CURRENT_DATE, status = CASE WHEN status IN ('Draft', 'Sent') THEN 'Accepted' ELSE status END
       WHERE id = ?`,
      [invoiceNumber, id]
    );
  });

  if (quotation.invoice_number) return getQuotationById(id);

  await logAudit({
    actor_user_id: userId,
    action: 'CONVERTED_TO_INVOICE',
    entity_type: 'quotation',
    entity_id: quotation.quotation_number,
    summary: `Estimate ${quotation.quotation_number} converted to official Invoice ${invoiceNumber}`,
    metadata: { invoice_number: invoiceNumber, amount: quotation.total_amount }
  });

  return getQuotationById(id);
};

// 7. Update Quotation Status
export const updateQuotationStatus = async (id, status, userId) => {
  const validStatuses = ['Draft', 'Sent', 'Accepted', 'Rejected', 'Expired', 'Superseded'];
  if (!validStatuses.includes(status)) {
    const error = new Error(`Invalid status "${status}". Allowed: ${validStatuses.join(', ')}`);
    error.statusCode = 400;
    throw error;
  }

  const current = await getQuotationById(id);

  const [res] = await pool.query(
    'UPDATE quotations SET status = ? WHERE id = ?',
    [status, id]
  );

  if (res.affectedRows === 0) {
    const error = new Error('Quotation not found');
    error.statusCode = 404;
    throw error;
  }

  await logAudit({
    actor_user_id: userId,
    action: 'STATUS_CHANGED',
    entity_type: 'quotation',
    entity_id: current.quotation_number,
    summary: `Estimate ${current.quotation_number} status changed to ${status}`,
    metadata: { old_status: current.status, new_status: status }
  });

  return getQuotationById(id);
};

// 8. Delete Quotation
export const deleteQuotation = async (id, userId) => {
  const [rows] = await pool.query('SELECT status, quotation_number FROM quotations WHERE id = ?', [id]);
  if (rows.length === 0) {
    const error = new Error('Quotation not found');
    error.statusCode = 404;
    throw error;
  }

  const quoteNum = rows[0].quotation_number;

  await pool.query('DELETE FROM quotations WHERE id = ?', [id]);

  await logAudit({
    actor_user_id: userId,
    action: 'DELETED',
    entity_type: 'quotation',
    entity_id: quoteNum,
    summary: `Deleted quotation record ${quoteNum}`,
    metadata: { quotation_number: quoteNum }
  });

  return { message: 'Quotation deleted successfully' };
};

// 9. Financial & Quotations Metrics Summary
export const getQuotationMetrics = async () => {
  const [totalRows] = await pool.query('SELECT COUNT(*) AS total_count, COALESCE(SUM(total_amount), 0) AS total_val FROM quotations');
  const [acceptedRows] = await pool.query("SELECT COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS val FROM quotations WHERE status = 'Accepted'");
  const [pendingRows] = await pool.query("SELECT COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS val FROM quotations WHERE status IN ('Draft', 'Sent')");
  const [expiredRows] = await pool.query("SELECT COUNT(*) AS count FROM quotations WHERE status = 'Expired'");

  const totalCount = Number(totalRows[0].total_count) || 0;
  const acceptedCount = Number(acceptedRows[0].count) || 0;
  const conversionRate = totalCount > 0 ? Math.round((acceptedCount / totalCount) * 100) : 0;

  return {
    total_count: totalCount,
    total_value: Number(totalRows[0].total_val) || 0,
    accepted_count: acceptedCount,
    accepted_value: Number(acceptedRows[0].val) || 0,
    pending_count: Number(pendingRows[0].count) || 0,
    pending_value: Number(pendingRows[0].val) || 0,
    expired_count: Number(expiredRows[0].count) || 0,
    conversion_rate: conversionRate
  };
};

