import pool from '../config/db.js';
import { generateReceiptNumber } from '../utils/financeNumbering.js';
import { numberToIndianWords } from '../utils/numberToWords.js';
import { logAudit } from '../utils/auditLogger.js';
import { withTransaction } from '../utils/withTransaction.js';

// 1. Record a New Payment for a Project
export const recordPayment = async (paymentData, userId) => {
  const {
    project_id,
    amount_paid,
    payment_date = new Date().toISOString().slice(0, 10),
    payment_method = 'UPI',
    transaction_reference = null,
    invoice_number = null,
    invoice_amount = null,
    payment_status = null,
    notes = null
  } = paymentData;

  const { paymentId, receiptNumber, finalPaymentStatus, createdProjectId, projectActivated } = await withTransaction(async (connection) => {
    let project = null;
    let quotation = null;
    let projectWasAlreadyLinked = false;
    if (invoice_number) {
      const [quotationRows] = await connection.query(
        'SELECT * FROM quotations WHERE invoice_number = ? FOR UPDATE', [invoice_number]
      );
      if (quotationRows.length === 0) {
        const error = new Error('Issued invoice not found. Select an invoice from the list.');
        error.statusCode = 404;
        error.code = 'NOT_FOUND';
        throw error;
      }
      quotation = quotationRows[0];
      projectWasAlreadyLinked = Boolean(quotation.project_id);
      if (project_id && quotation.project_id && String(project_id) !== String(quotation.project_id)) {
        const error = new Error('Selected project does not belong to this invoice.');
        error.statusCode = 400;
        throw error;
      }
      if (quotation.project_id) {
        const [projectRows] = await connection.query(
          'SELECT id, client_id, total_cost FROM projects WHERE id = ? FOR UPDATE', [quotation.project_id]
        );
        project = projectRows[0] || null;
      } else {
        // Adopt a legacy project created manually for this exact estimate so
        // the new milestone flow does not create a duplicate for existing data.
        const [legacyProjects] = await connection.query(
          'SELECT id, client_id, total_cost FROM projects WHERE client_id = ? AND title = ? ORDER BY created_at DESC LIMIT 1 FOR UPDATE',
          [quotation.client_id, quotation.title]
        );
        if (legacyProjects.length) {
          project = legacyProjects[0];
        }
      }
    }

    if (!quotation && project_id) {
      const [projectRows] = await connection.query(
        'SELECT id, client_id, total_cost FROM projects WHERE id = ? FOR UPDATE', [project_id]
      );
      project = projectRows[0] || null;
      if (!project) {
        const error = new Error('Project not found');
        error.statusCode = 404;
        error.code = 'NOT_FOUND';
        throw error;
      }
    }
    if (!project && !quotation) {
      const error = new Error('Choose an issued invoice or an existing project.');
      error.statusCode = 400;
      throw error;
    }

    const projectTotal = Number(invoice_amount || quotation?.total_amount || project?.total_cost || 0);
    if (quotation && projectTotal !== Number(quotation.total_amount)) {
      const error = new Error('Payment invoice total does not match the issued invoice.');
      error.statusCode = 400;
      throw error;
    }
    const receiptNumber = paymentData.receipt_number || await generateReceiptNumber(invoice_number, payment_date, connection);

    const [pastPayments] = await connection.query(
      invoice_number
        ? 'SELECT COALESCE(SUM(amount_paid), 0) AS total_past FROM payments WHERE invoice_number = ?'
        : 'SELECT COALESCE(SUM(amount_paid), 0) AS total_past FROM payments WHERE project_id = ?',
      [invoice_number || project_id]
    );
    const totalPaidSoFar = Number(pastPayments[0].total_past) + Number(amount_paid);

    const finalPaymentStatus = payment_status || (
      projectTotal > 0 && totalPaidSoFar >= projectTotal ? 'Full Payment' : 'Part Payment'
    );

    let activeUserId = userId;
    if (!activeUserId) {
      const [userRows] = await connection.query('SELECT id FROM users LIMIT 1');
      if (userRows.length > 0) activeUserId = userRows[0].id;
    }

    await connection.query(
      `INSERT INTO payments
        (receipt_number, invoice_number, project_id, client_id, amount_paid, invoice_amount, payment_status, payment_date, payment_method, transaction_reference, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        receiptNumber,
        invoice_number || null,
        project?.id || null,
        quotation?.client_id || project?.client_id,
        amount_paid,
        projectTotal,
        finalPaymentStatus,
        payment_date,
        payment_method,
        transaction_reference,
        notes,
        activeUserId
      ]
    );

    const [paymentRows] = await connection.query(
      'SELECT id FROM payments WHERE receipt_number = ? ORDER BY created_at DESC LIMIT 1',
      [receiptNumber]
    );

    let createdProjectId = null;
    let projectActivated = false;
    if (quotation && !projectWasAlreadyLinked && projectTotal > 0) {
      let milestones = quotation.payment_milestones || [];
      if (typeof milestones === 'string') {
        try { milestones = JSON.parse(milestones); } catch { milestones = []; }
      }
      const firstMilestone = Array.isArray(milestones) && milestones.length
        ? Math.max(0, Number(milestones[0].percent) || 0)
        : 40;
      const paidTotal = Number(pastPayments[0].total_past) + Number(amount_paid);
      if (paidTotal >= projectTotal * firstMilestone / 100) {
        projectActivated = true;
        if (!project) {
          const [idRows] = await connection.query('SELECT UUID() AS id');
          createdProjectId = idRows[0].id;
          project = { id: createdProjectId, client_id: quotation.client_id, total_cost: projectTotal };
          await connection.query(
            `INSERT INTO projects
              (id, client_id, source_quotation_id, title, category, description, total_cost, status, start_date, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'In Progress', ?, ?)`,
            [project.id, quotation.client_id, quotation.id, quotation.title, quotation.project_type || 'Website / Web App',
              quotation.notes || quotation.title, projectTotal, payment_date, userId || null]
          );
        } else {
          await connection.query(
            'UPDATE projects SET source_quotation_id = ?, total_cost = ?, status = \'In Progress\', start_date = COALESCE(start_date, ?) WHERE id = ?',
            [quotation.id, projectTotal, payment_date, project.id]
          );
        }
        const scopeModules = quotation.scope_modules || [];
        const parsedScope = typeof scopeModules === 'string'
          ? (() => { try { return JSON.parse(scopeModules); } catch { return []; } })()
          : scopeModules;
        const [existingModuleRows] = await connection.query(
          'SELECT COUNT(*) AS module_count FROM project_modules WHERE project_id = ?', [project.id]
        );
        for (const scope of (Number(existingModuleRows[0].module_count) === 0 && Array.isArray(parsedScope) ? parsedScope : [])) {
          const moduleName = String(scope?.module || '').trim();
          if (!moduleName) continue;
          await connection.query(
            `INSERT INTO project_modules
              (id, project_id, sub_project_id, client_id, module_name, category, status, progress_percent, start_date, cost, description, created_by)
             VALUES (UUID(), ?, NULL, ?, ?, ?, 'Planning', 0, ?, 0, ?, ?)`,
            [project.id, quotation.client_id, moduleName, quotation.project_type || 'Website', payment_date,
              scope.deliverables || null, userId || null]
          );
        }
        await connection.query('UPDATE quotations SET project_id = ? WHERE id = ?', [project.id, quotation.id]);
        await connection.query('UPDATE payments SET project_id = ? WHERE invoice_number = ?', [project.id, invoice_number]);
        await connection.query(
          `INSERT INTO project_activities (id, project_id, activity_type, status, notes, created_by)
           VALUES (UUID(), ?, 'Creation', 'In Progress', ?, ?)`,
          [project.id, `Project activated from estimate ${quotation.quotation_number} after ${firstMilestone}% kickoff payment; estimate scope synchronized.`, userId || null]
        );
      }
    }

    return { paymentId: paymentRows[0].id, receiptNumber, finalPaymentStatus, createdProjectId, projectActivated };
  });

  // Audit Log
  await logAudit({
    actor_user_id: userId,
    action: 'PAYMENT_RECORDED',
    entity_type: 'payment',
    entity_id: receiptNumber,
    summary: `Payment Receipt ${receiptNumber} recorded for ₹ ${Number(amount_paid).toLocaleString('en-IN')} (${finalPaymentStatus})`,
    metadata: { receipt_number: receiptNumber, amount_paid, invoice_number, payment_method, created_project_id: createdProjectId }
  });

  const payment = await getPaymentById(paymentId);
  return { ...payment, project_activated: projectActivated, created_project_id: createdProjectId };
};

// 2. Get All Payments (with filters by project or client)
export const getPayments = async ({ project_id, client_id }) => {
  let query = `
    SELECT 
      pm.*,
      p.title AS project_title,
      p.total_cost AS project_total_cost,
      c.name AS client_name,
      c.company_name AS client_company,
      c.email AS client_email,
      c.phone AS client_phone,
      c.billing_address AS client_billing_address,
      u.full_name AS recorded_by_name
    FROM payments pm
    LEFT JOIN projects p ON pm.project_id = p.id
    JOIN clients c ON pm.client_id = c.id
    LEFT JOIN users u ON pm.recorded_by = u.id
    WHERE 1=1
  `;
  const params = [];

  if (project_id) {
    query += ' AND pm.project_id = ?';
    params.push(project_id);
  }

  if (client_id) {
    query += ' AND pm.client_id = ?';
    params.push(client_id);
  }

  query += ' ORDER BY pm.payment_date DESC, pm.created_at DESC';

  const [rows] = await pool.query(query, params);
  return rows.map(p => ({
    ...p,
    amount_in_words: numberToIndianWords(p.amount_paid)
  }));
};

// 3. Get Single Payment by ID
export const getPaymentById = async (id) => {
  const [rows] = await pool.query(
    `SELECT 
      pm.*,
      p.title AS project_title,
      p.total_cost AS project_total_cost,
      c.name AS client_name,
      c.company_name AS client_company,
      c.email AS client_email,
      c.phone AS client_phone,
      c.billing_address AS client_billing_address,
      u.full_name AS recorded_by_name
    FROM payments pm
    LEFT JOIN projects p ON pm.project_id = p.id
    JOIN clients c ON pm.client_id = c.id
    LEFT JOIN users u ON pm.recorded_by = u.id
    WHERE pm.id = ?`,
    [id]
  );

  if (rows.length === 0) {
    const error = new Error('Payment record not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const payment = rows[0];
  payment.amount_in_words = numberToIndianWords(payment.amount_paid);
  return payment;
};

// 4. Update Payment Record
export const updatePayment = async (id, updateData, userId) => {
  const editableFields = [
    'amount_paid',
    'payment_date',
    'payment_method',
    'transaction_reference',
    'invoice_number',
    'invoice_amount',
    'payment_status',
    'notes'
  ];
  const fields = [];
  const values = [];

  for (const field of editableFields) {
    if (Object.hasOwn(updateData, field)) {
      fields.push(`${field} = ?`);
      values.push(updateData[field]);
    }
  }

  if (fields.length > 0) {
    values.push(id);
    await pool.query(`UPDATE payments SET ${fields.join(', ')} WHERE id = ?`, values);
  }

  return await getPaymentById(id);
};

// 5. Delete Payment Record
export const deletePayment = async (id, userId) => {
  const [rows] = await pool.query('SELECT receipt_number, amount_paid FROM payments WHERE id = ?', [id]);
  if (rows.length === 0) {
    const error = new Error('Payment record not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const receiptNum = rows[0].receipt_number;
  await pool.query('DELETE FROM payments WHERE id = ?', [id]);

  await logAudit({
    actor_user_id: userId,
    action: 'PAYMENT_DELETED',
    entity_type: 'payment',
    entity_id: receiptNum,
    summary: `Deleted payment receipt ${receiptNum}`,
    metadata: { receipt_number: receiptNum }
  });

  return { message: 'Payment record deleted successfully' };
};

// 6. Overall Financial Summary (Dashboard Metrics)
export const getFinancialSummary = async () => {
  // Total Project Value
  const [totalCostRows] = await pool.query('SELECT COALESCE(SUM(total_cost), 0) AS total_project_value FROM projects');
  
  // Total Collected Amount
  const [totalPaidRows] = await pool.query('SELECT COALESCE(SUM(amount_paid), 0) AS total_collected FROM payments');

  const totalProjectValue = Number(totalCostRows[0].total_project_value);
  const totalCollected = Number(totalPaidRows[0].total_collected);
  const totalPendingDue = totalProjectValue - totalCollected;

  return {
    total_project_value: totalProjectValue,
    total_collected: totalCollected,
    total_pending_due: totalPendingDue
  };
};
