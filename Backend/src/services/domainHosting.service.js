import pool from '../models/db.js';
import { createRequire } from 'module';
import { generateEstimateNumber, generateInvoiceNumber } from '../utils/financeNumbering.js';
import { logAudit } from '../utils/auditLogger.js';
import { withTransaction } from '../utils/withTransaction.js';

const require = createRequire(import.meta.url);

// Helper: Resolve client row by client.id OR converted_from_lead_id
async function resolveClient(clientId) {
  let [rows] = await pool.query('SELECT * FROM clients WHERE id = ?', [clientId]);
  if (rows.length === 0) {
    [rows] = await pool.query('SELECT * FROM clients WHERE converted_from_lead_id = ?', [clientId]);
  }
  return rows[0] || null;
}

// Helper: Clean empty date strings to null
function cleanDate(val) {
  if (!val || String(val).trim() === '') return null;
  return String(val).slice(0, 10);
}

// Helper: Parse YYYY-MM-DD or Date into local midnight without UTC day shift
function parseDateLocal(d) {
  if (!d) return null;
  const s = typeof d === 'string' ? d.trim() : null;
  if (s && /^\d{4}-\d{2}-\d{2}/.test(s)) {
    const [y, m, day] = s.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, day, 0, 0, 0, 0);
  }
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return null;
  dt.setHours(0, 0, 0, 0);
  return dt;
}

// Helper: Format local Date into YYYY-MM-DD without UTC conversion shift
function formatYmdLocal(dt) {
  if (!dt || Number.isNaN(dt.getTime())) return null;
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Helper: Compute nearest expiry & alert flags dynamically
function enrichRecord(row) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const domExp = parseDateLocal(row.domain_expiry_date);
  const hostExp = parseDateLocal(row.hosting_expiry_date);

  let nearestExp = null;
  let nearestType = null;

  if (domExp && hostExp) {
    if (domExp.getTime() === hostExp.getTime()) {
      nearestExp = domExp;
      nearestType = 'Domain & Hosting';
    } else if (domExp < hostExp) {
      nearestExp = domExp;
      nearestType = 'Domain';
    } else {
      nearestExp = hostExp;
      nearestType = 'Hosting';
    }
  } else if (domExp) {
    nearestExp = domExp;
    nearestType = 'Domain';
  } else if (hostExp) {
    nearestExp = hostExp;
    nearestType = 'Hosting';
  }

  const reminderDays = Number(row.reminder_days_before || 30);
  const diffDays = nearestExp
    ? Math.ceil((nearestExp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
    : null;

  const domDays = domExp ? Math.ceil((domExp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)) : null;
  const hostDays = hostExp ? Math.ceil((hostExp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)) : null;

  const isExpired = diffDays !== null && diffDays < 0 && row.status !== 'Cancelled' && row.status !== 'Suspended';
  const isExpiringSoon =
    diffDays !== null &&
    diffDays >= 0 &&
    diffDays <= reminderDays &&
    row.status !== 'Cancelled' &&
    row.status !== 'Suspended';

  let effectiveStatus = row.status || 'Active';
  if (effectiveStatus !== 'Cancelled' && effectiveStatus !== 'Suspended') {
    if (isExpired) effectiveStatus = 'Expired';
    else if (isExpiringSoon) effectiveStatus = 'Expiring Soon';
    else effectiveStatus = 'Active';
  }

  let alertLevel = 'healthy';
  if (isExpired) alertLevel = 'expired';
  else if (diffDays !== null && diffDays <= 7) alertLevel = 'critical';
  else if (isExpiringSoon) alertLevel = 'warning';

  const totalYearlyCost =
    Number(row.domain_renewal_cost || 0) +
    Number(row.hosting_renewal_cost || 0) +
    Number(row.maintenance_charge || 0);

  return {
    ...row,
    nearest_expiry_date: nearestExp ? formatYmdLocal(nearestExp) : null,
    nearest_expiry_type: nearestType,
    days_until_expiry: diffDays,
    domain_days_left: domDays,
    hosting_days_left: hostDays,
    is_expired: isExpired,
    is_expiring_soon: isExpiringSoon,
    needs_maintenance_alert: isExpired || isExpiringSoon,
    effective_status: effectiveStatus,
    alert_level: alertLevel,
    total_yearly_cost: totalYearlyCost
  };
}

// Build professional bilingual/clear maintenance reminder message for client & team
export function buildMaintenanceReminderMessage(record) {
  const enriched = record.nearest_expiry_date !== undefined ? record : enrichRecord(record);
  const clientName = enriched.client_name || 'Valued Client';
  const expDateStr = enriched.nearest_expiry_date
    ? new Date(enriched.nearest_expiry_date).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    : 'upcoming date';

  const statusLine = enriched.is_expired
    ? `has EXPIRED (${Math.abs(enriched.days_until_expiry)} days ago on ${expDateStr})`
    : `is due for yearly renewal & maintenance in ${enriched.days_until_expiry} days (on ${expDateStr})`;

  const feeLine =
    enriched.total_yearly_cost > 0
      ? `Annual Renewal / Maintenance Fee: ₹${Number(enriched.total_yearly_cost).toLocaleString('en-IN')}`
      : 'Please confirm renewal approval so services continue without interruption.';

  const ownershipNote =
    enriched.domain_ownership === 'Client Owned' && enriched.hosting_ownership === 'Client Owned'
      ? 'Note: Since this account is self-managed under your credentials, please complete the renewal before expiry or share access for assistance.'
      : 'Our Hertzsoft technical team is ready to process your renewal & server maintenance checks immediately upon confirmation.';

  return [
    `Hello ${clientName},`,
    ``,
    `This is an advance maintenance & renewal reminder from Hertzsoft Technologies.`,
    `Your ${enriched.nearest_expiry_type || enriched.record_type} for "${enriched.domain_name}" ${statusLine}.`,
    feeLine,
    ``,
    ownershipNote,
    ``,
    `Regards,`,
    `Hertzsoft Technologies — Operations & Maintenance Team`
  ].join('\n');
}

// 1. Get all Domain & Hosting records (with optional filters)
export const getDomainHostingRecords = async ({
  client_id,
  project_id,
  ownership,
  alert_filter,
  search
} = {}) => {
  let query = `
    SELECT 
      dh.*,
      c.name AS client_name,
      c.company_name AS client_company,
      c.phone AS client_phone,
      c.whatsapp_no AS client_whatsapp,
      c.email AS client_email,
      c.client_number,
      p.title AS project_title
    FROM domain_hosting_records dh
    JOIN clients c ON dh.client_id = c.id
    LEFT JOIN projects p ON dh.project_id = p.id
    WHERE 1=1
  `;
  const params = [];

  if (client_id) {
    const resolved = await resolveClient(client_id);
    query += ' AND dh.client_id = ?';
    params.push(resolved ? resolved.id : client_id);
  }

  if (project_id) {
    query += ' AND dh.project_id = ?';
    params.push(project_id);
  }

  if (ownership === 'Hertzsoft Managed' || ownership === 'Client Owned') {
    query += ' AND (dh.domain_ownership = ? OR dh.hosting_ownership = ?)';
    params.push(ownership, ownership);
  }

  if (search) {
    query +=
      ' AND (dh.domain_name LIKE ? OR dh.domain_provider LIKE ? OR dh.hosting_provider LIKE ? OR c.name LIKE ? OR c.company_name LIKE ? OR p.title LIKE ?)';
    const s = `%${search}%`;
    params.push(s, s, s, s, s, s);
  }

  query += ' ORDER BY COALESCE(LEAST(COALESCE(dh.domain_expiry_date, "9999-12-31"), COALESCE(dh.hosting_expiry_date, "9999-12-31")), "9999-12-31") ASC, dh.created_at DESC';

  const [rows] = await pool.query(query, params);
  let enriched = rows.map(enrichRecord);

  if (alert_filter === 'expiring_soon') {
    enriched = enriched.filter((r) => r.is_expiring_soon);
  } else if (alert_filter === 'expired') {
    enriched = enriched.filter((r) => r.is_expired);
  } else if (alert_filter === 'attention') {
    enriched = enriched.filter((r) => r.needs_maintenance_alert);
  } else if (alert_filter === 'active') {
    enriched = enriched.filter((r) => !r.needs_maintenance_alert && r.effective_status === 'Active');
  }

  return enriched;
};

// 2. Get consolidated 30-day pre-expiry Maintenance Alerts for Dashboard, Navbar & Cron
export const getMaintenanceAlerts = async () => {
  const all = await getDomainHostingRecords();
  const attention = all.filter((r) => r.needs_maintenance_alert);
  const expiringSoon = attention.filter((r) => r.is_expiring_soon);
  const expired = attention.filter((r) => r.is_expired);

  return {
    total_alerts: attention.length,
    expiring_soon_count: expiringSoon.length,
    expired_count: expired.length,
    total_tracked: all.length,
    hertzsoft_managed_count: all.filter(
      (r) => r.domain_ownership === 'Hertzsoft Managed' || r.hosting_ownership === 'Hertzsoft Managed'
    ).length,
    client_owned_count: all.filter(
      (r) => r.domain_ownership === 'Client Owned' && r.hosting_ownership === 'Client Owned'
    ).length,
    alerts: attention.map((item) => ({
      ...item,
      recommended_message: buildMaintenanceReminderMessage(item)
    }))
  };
};

// 3. Get single Domain/Hosting record with logs
export const getDomainHostingById = async (id) => {
  const [rows] = await pool.query(
    `SELECT dh.*, 
            c.name AS client_name, c.company_name AS client_company, c.phone AS client_phone,
            c.whatsapp_no AS client_whatsapp, c.email AS client_email, c.client_number,
            p.title AS project_title
     FROM domain_hosting_records dh
     JOIN clients c ON dh.client_id = c.id
     LEFT JOIN projects p ON dh.project_id = p.id
     WHERE dh.id = ?`,
    [id]
  );

  if (rows.length === 0) {
    const err = new Error('Domain/Hosting record not found');
    err.statusCode = 404;
    err.code = 'NOT_FOUND';
    throw err;
  }

  const [logs] = await pool.query(
    `SELECT mal.*, u.full_name AS created_by_name
     FROM maintenance_alert_logs mal
     LEFT JOIN users u ON mal.created_by = u.id
     WHERE mal.record_id = ?
     ORDER BY mal.created_at DESC
     LIMIT 30`,
    [id]
  );

  const enriched = enrichRecord(rows[0]);
  enriched.logs = logs;
  enriched.recommended_message = buildMaintenanceReminderMessage(enriched);
  return enriched;
};

// 4. Create Domain & Hosting yearly record
export const createDomainHostingRecord = async (data, userId) => {
  const {
    client_id,
    project_id = null,
    record_type = 'Domain + Hosting',
    domain_name,
    domain_ownership = 'Hertzsoft Managed',
    hosting_ownership = 'Hertzsoft Managed',
    domain_provider = null,
    hosting_provider = null,
    hosting_plan = null,
    purchase_date = null,
    domain_expiry_date = null,
    hosting_expiry_date = null,
    renewal_cycle = 'Yearly',
    domain_renewal_cost = 0,
    hosting_renewal_cost = 0,
    maintenance_charge = 0,
    auto_renew = false,
    reminder_days_before = 30,
    status = 'Active',
    notes = null
  } = data;

  const client = await resolveClient(client_id);
  if (!client) {
    const err = new Error('Client record not found for domain/hosting link');
    err.statusCode = 404;
    err.code = 'NOT_FOUND';
    throw err;
  }

  await pool.query(
    `INSERT INTO domain_hosting_records (
      id, client_id, project_id, record_type, domain_name,
      domain_ownership, hosting_ownership, domain_provider, hosting_provider, hosting_plan,
      purchase_date, domain_expiry_date, hosting_expiry_date, renewal_cycle,
      domain_renewal_cost, hosting_renewal_cost, maintenance_charge, auto_renew,
      reminder_days_before, status, notes, created_by
    ) VALUES (UUID(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      client.id,
      project_id || null,
      record_type,
      domain_name.trim(),
      domain_ownership,
      hosting_ownership,
      domain_provider || null,
      hosting_provider || null,
      hosting_plan || null,
      cleanDate(purchase_date),
      cleanDate(domain_expiry_date),
      cleanDate(hosting_expiry_date),
      renewal_cycle,
      Number(domain_renewal_cost || 0),
      Number(hosting_renewal_cost || 0),
      Number(maintenance_charge || 0),
      Boolean(auto_renew),
      Number(reminder_days_before || 30),
      status,
      notes || null,
      userId || null
    ]
  );

  const [created] = await pool.query(
    'SELECT * FROM domain_hosting_records ORDER BY created_at DESC LIMIT 1'
  );
  return await getDomainHostingById(created[0].id);
};

// Issue a standalone domain/hosting invoice while keeping it inside the shared
// invoice and payment ledger. It deliberately has no project link.
export const createDomainHostingInvoice = async (recordId, data, userId) => {
  const invoiceDate = cleanDate(data.invoice_date) || new Date().toISOString().slice(0, 10);
  const dateObj = new Date(`${invoiceDate}T12:00:00`);
  dateObj.setDate(dateObj.getDate() + 15);
  const dueDate = cleanDate(data.due_date) || dateObj.toISOString().slice(0, 10);
  const taxRate = Number(data.tax_rate || 0);
  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
    const err = new Error('Tax rate must be between 0 and 100%.');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  let quotationId;
  let invoiceNumber;
  let subtotal = 0;
  await withTransaction(async (connection) => {
    const [rows] = await connection.query(
      `SELECT dh.*, c.name AS client_name
       FROM domain_hosting_records dh
       JOIN clients c ON c.id = dh.client_id
       WHERE dh.id = ? FOR UPDATE`,
      [recordId]
    );
    const record = rows[0];
    if (!record) {
      const err = new Error('Domain/hosting record not found.');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }

    const items = [];
    if (Number(record.domain_renewal_cost || 0) > 0) {
      items.push({ description: 'Domain Renewal', quantity: 1, rate: Number(record.domain_renewal_cost) });
    }
    if (Number(record.hosting_renewal_cost || 0) > 0) {
      items.push({ description: record.hosting_plan ? `Shared Web Hosting - ${record.hosting_plan}` : 'Shared Web Hosting', quantity: 1, rate: Number(record.hosting_renewal_cost) });
    }
    if (Number(record.maintenance_charge || 0) > 0) {
      items.push({ description: 'Maintenance Service', quantity: 1, rate: Number(record.maintenance_charge) });
    }
    subtotal = Math.round(items.reduce((sum, item) => sum + item.rate * item.quantity, 0) * 100) / 100;
    if (!items.length || subtotal <= 0) {
      const err = new Error('Add a domain, hosting, or maintenance amount to this record before issuing its invoice.');
      err.statusCode = 400;
      err.code = 'INVOICE_AMOUNT_REQUIRED';
      throw err;
    }

    const taxAmount = Math.round(subtotal * taxRate) / 100;
    const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;
    const quotationNumber = await generateEstimateNumber(invoiceDate, connection);
    invoiceNumber = await generateInvoiceNumber(invoiceDate, connection);
    const invoiceDetails = {
      domain_name: record.domain_name,
      subscription_id: String(data.subscription_id || '').trim(),
      hosting_type: String(data.hosting_type || record.record_type || 'Domain & Hosting').trim(),
      hosting_plan: String(data.hosting_plan || record.hosting_plan || '').trim(),
      subscription_type: String(data.subscription_type || 'Renewal').trim(),
      validity: String(data.validity || record.renewal_cycle || 'Yearly').trim(),
      activation_date: cleanDate(data.activation_date) || cleanDate(record.purchase_date),
      domain_expiry_date: cleanDate(data.domain_expiry_date) || cleanDate(record.domain_expiry_date),
      hosting_expiry_date: cleanDate(data.hosting_expiry_date) || cleanDate(record.hosting_expiry_date)
    };

    const [insertResult] = await connection.query(
      `INSERT INTO quotations
        (quotation_number, version, client_id, project_id, title, quotation_date, invoice_number, invoice_date,
         valid_until, timeline, project_type, status, subtotal, discount_rate, discount_amount, tax_rate,
         tax_amount, total_amount, terms_and_conditions, notes, scope_modules, third_party_costs,
         payment_milestones, created_by, invoice_category, domain_hosting_record_id, invoice_details)
       VALUES (?, 1, ?, NULL, ?, ?, ?, ?, ?, ?, 'Domain & Hosting', 'Accepted', ?, 0, 0, ?, ?, ?, ?, ?, '[]', '[]', '[]', ?, 'Domain Hosting', ?, ?)` ,
      [
        quotationNumber,
        record.client_id,
        `${record.domain_name} domain and hosting`,
        invoiceDate,
        invoiceNumber,
        invoiceDate,
        dueDate,
        invoiceDetails.validity,
        subtotal,
        taxRate,
        taxAmount,
        totalAmount,
        'Payment is due by the date shown. Domain and hosting services are provided for the validity period listed in the service details.',
        data.notes ? String(data.notes).trim() : null,
        userId || null,
        record.id,
        JSON.stringify(invoiceDetails)
      ]
    );
    quotationId = insertResult.insertId;

    const [idRows] = await connection.query(
      'SELECT id FROM quotations WHERE quotation_number = ? AND version = 1 ORDER BY created_at DESC LIMIT 1',
      [quotationNumber]
    );
    quotationId = idRows[0]?.id;
    if (!quotationId) throw new Error('Could not create the domain/hosting invoice.');

    await connection.query(
      `INSERT INTO quotation_items
        (quotation_id, description, quantity, rate, discount_percent, tax_percent, amount, sort_order)
       VALUES ?`,
      [items.map((item, index) => [quotationId, item.description, item.quantity, item.rate, 0, 0, item.rate, index])]
    );
  });

  await logAudit({
    actor_user_id: userId,
    action: 'DOMAIN_HOSTING_INVOICE_ISSUED',
    entity_type: 'quotation',
    entity_id: invoiceNumber,
    summary: `Issued domain/hosting Invoice ${invoiceNumber} for ${recordId} (INR ${subtotal.toFixed(2)} before tax)`,
    metadata: { invoice_number: invoiceNumber, domain_hosting_record_id: recordId, subtotal, tax_rate: taxRate }
  });

  const { getQuotationById } = await import('./quotation.service.js');
  return getQuotationById(quotationId);
};

// 5. Update Domain & Hosting record
export const updateDomainHostingRecord = async (id, updateData) => {
  const existing = await getDomainHostingById(id);

  const allowed = [
    'client_id',
    'project_id',
    'record_type',
    'domain_name',
    'domain_ownership',
    'hosting_ownership',
    'domain_provider',
    'hosting_provider',
    'hosting_plan',
    'purchase_date',
    'domain_expiry_date',
    'hosting_expiry_date',
    'renewal_cycle',
    'domain_renewal_cost',
    'hosting_renewal_cost',
    'maintenance_charge',
    'auto_renew',
    'reminder_days_before',
    'status',
    'notes'
  ];

  const fields = [];
  const values = [];

  for (const key of allowed) {
    if (updateData[key] !== undefined) {
      let val = updateData[key];
      if (['purchase_date', 'domain_expiry_date', 'hosting_expiry_date'].includes(key)) {
        val = cleanDate(val);
      } else if (['domain_renewal_cost', 'hosting_renewal_cost', 'maintenance_charge'].includes(key)) {
        val = Number(val || 0);
      } else if (key === 'reminder_days_before') {
        val = Number(val || 30);
      } else if (key === 'auto_renew') {
        val = Boolean(val);
      } else if (key === 'client_id') {
        const resolved = await resolveClient(val);
        val = resolved ? resolved.id : val;
      } else if (key === 'project_id' && val === '') {
        val = null;
      }
      fields.push(`${key} = ?`);
      values.push(val);
    }
  }

  if (fields.length > 0) {
    values.push(existing.id);
    await pool.query(`UPDATE domain_hosting_records SET ${fields.join(', ')} WHERE id = ?`, values);
  }

  return await getDomainHostingById(existing.id);
};

// 6. Renew Domain / Hosting (+1 Year default) and reset alert cycle
export const renewDomainHostingRecord = async (
  id,
  { target = 'both', years = 1, custom_domain_expiry = null, custom_hosting_expiry = null, notes = '' } = {},
  userId = null
) => {
  const rec = await getDomainHostingById(id);
  const yrCount = Math.max(1, Number(years) || 1);

  const advanceDate = (curr) => {
    const base = curr ? parseDateLocal(curr) : new Date();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const startFrom = base && base >= today ? new Date(base) : today;
    startFrom.setFullYear(startFrom.getFullYear() + yrCount);
    return formatYmdLocal(startFrom);
  };

  let newDomExp = rec.domain_expiry_date ? String(rec.domain_expiry_date).slice(0, 10) : null;
  let newHostExp = rec.hosting_expiry_date ? String(rec.hosting_expiry_date).slice(0, 10) : null;

  if (custom_domain_expiry) newDomExp = cleanDate(custom_domain_expiry);
  else if ((target === 'both' || target === 'domain') && newDomExp) newDomExp = advanceDate(newDomExp);

  if (custom_hosting_expiry) newHostExp = cleanDate(custom_hosting_expiry);
  else if ((target === 'both' || target === 'hosting') && newHostExp) newHostExp = advanceDate(newHostExp);

  await pool.query(
    `UPDATE domain_hosting_records 
     SET domain_expiry_date = ?, hosting_expiry_date = ?, status = 'Active',
         last_team_alert_at = NULL, last_client_notified_at = NULL
     WHERE id = ?`,
    [newDomExp, newHostExp, rec.id]
  );

  await pool.query(
    `INSERT INTO maintenance_alert_logs (id, record_id, client_id, alert_target, channel, message, delivery_status, created_by)
     VALUES (UUID(), ?, ?, 'System Renewal', 'ERP Action', ?, 'Logged', ?)`,
    [
      rec.id,
      rec.client_id,
      notes || `Renewed ${target} by ${yrCount} year(s). New domain expiry: ${newDomExp || 'N/A'}, hosting expiry: ${newHostExp || 'N/A'}.`,
      userId
    ]
  );

  return await getDomainHostingById(rec.id);
};

// Optional email / webhook dispatcher (used automatically if configured in .env)
async function tryExternalDispatch(record, channel, messageText) {
  let autoDispatched = false;
  let dispatchInfo = null;

  // 1. Optional WhatsApp Webhook (e.g. WATI / Interakt / Twilio / Meta Cloud Proxy)
  if ((channel === 'WhatsApp' || channel === 'Auto') && process.env.WHATSAPP_WEBHOOK_URL) {
    try {
      const resp = await fetch(process.env.WHATSAPP_WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.WHATSAPP_WEBHOOK_TOKEN
            ? { Authorization: `Bearer ${process.env.WHATSAPP_WEBHOOK_TOKEN}` }
            : {})
        },
        body: JSON.stringify({
          to: record.client_whatsapp || record.client_phone,
          client_name: record.client_name,
          domain_name: record.domain_name,
          expiry_date: record.nearest_expiry_date,
          days_left: record.days_until_expiry,
          message: messageText
        })
      });
      if (resp.ok) {
        autoDispatched = true;
        dispatchInfo = 'Sent via configured WhatsApp Webhook';
      }
    } catch (err) {
      console.error('WhatsApp webhook error:', err.message);
    }
  }

  // 2. Optional SMTP Email via nodemailer if installed & configured
  if ((channel === 'Email' || channel === 'Auto') && process.env.SMTP_HOST && process.env.SMTP_USER && record.client_email) {
    try {
      const nodemailer = require('nodemailer');
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        }
      });

      await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: record.client_email,
        subject: `Maintenance & Renewal Reminder: ${record.domain_name} (Expires ${record.nearest_expiry_date || 'Soon'})`,
        text: messageText
      });
      autoDispatched = true;
      dispatchInfo = 'Sent via SMTP Email';
    } catch (err) {
      console.warn('SMTP Email not dispatched automatically (configure nodemailer & SMTP env):', err.message);
    }
  }

  return { autoDispatched, dispatchInfo };
}

// 7. Notify Client (logs reminder, tries external automation if configured, returns WhatsApp + Mailto links)
export const notifyClientForRecord = async (
  id,
  { channel = 'WhatsApp', custom_message = null } = {},
  userId = null
) => {
  const rec = await getDomainHostingById(id);
  const messageText = custom_message || buildMaintenanceReminderMessage(rec);

  const { autoDispatched, dispatchInfo } = await tryExternalDispatch(rec, channel, messageText);

  await pool.query(
    `UPDATE domain_hosting_records SET last_client_notified_at = NOW(), client_notify_channel = ? WHERE id = ?`,
    [channel, rec.id]
  );

  await pool.query(
    `INSERT INTO maintenance_alert_logs (id, record_id, client_id, alert_target, channel, message, delivery_status, created_by)
     VALUES (UUID(), ?, ?, 'Client', ?, ?, ?, ?)`,
    [rec.id, rec.client_id, channel, messageText, autoDispatched ? 'Sent' : 'Logged', userId]
  );

  const digits = String(rec.client_whatsapp || rec.client_phone || '').replace(/\D/g, '');
  const cleanPhone = digits.length === 10 ? `91${digits}` : digits;
  const whatsappUrl = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(messageText)}`
    : null;

  const subject = `Renewal & Maintenance Alert: ${rec.domain_name}`;
  const mailtoUrl = rec.client_email
    ? `mailto:${encodeURIComponent(rec.client_email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(messageText)}`
    : null;
  const gmailUrl = rec.client_email
    ? `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(rec.client_email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(messageText)}`
    : null;

  return {
    record: await getDomainHostingById(rec.id),
    message_text: messageText,
    whatsapp_url: whatsappUrl,
    mailto_url: mailtoUrl,
    gmail_url: gmailUrl,
    auto_dispatched: autoDispatched,
    dispatch_info: dispatchInfo || 'Reminder logged & ready for instant WhatsApp/Email delivery'
  };
};

// 8. Delete Domain & Hosting record
export const deleteDomainHostingRecord = async (id) => {
  const [res] = await pool.query('DELETE FROM domain_hosting_records WHERE id = ?', [id]);
  if (res.affectedRows === 0) {
    const err = new Error('Domain/Hosting record not found');
    err.statusCode = 404;
    err.code = 'NOT_FOUND';
    throw err;
  }
  await pool.query('DELETE FROM maintenance_alert_logs WHERE record_id = ?', [id]);
  return { message: 'Domain/Hosting record deleted successfully' };
};

// 9. Automated Daily Maintenance Alert Scanner (syncs DB status + logs 30-day team alerts + optional auto-client dispatch)
export const runDailyMaintenanceAlertScan = async () => {
  try {
    const records = await getDomainHostingRecords();
    let teamAlertsCreated = 0;
    let clientAlertsSent = 0;

    for (const rec of records) {
      if (rec.status !== rec.effective_status && rec.status !== 'Cancelled' && rec.status !== 'Suspended') {
        await pool.query('UPDATE domain_hosting_records SET status = ? WHERE id = ?', [
          rec.effective_status,
          rec.id
        ]);
      }

      if (!rec.needs_maintenance_alert) continue;

      const msg = buildMaintenanceReminderMessage(rec);

      // Log ERP Team Alert at most once every 7 days
      const lastTeamAt = rec.last_team_alert_at ? new Date(rec.last_team_alert_at) : null;
      const daysSinceTeamAlert = lastTeamAt
        ? (Date.now() - lastTeamAt.getTime()) / (1000 * 60 * 60 * 24)
        : 999;

      if (daysSinceTeamAlert >= 7) {
        await pool.query(
          `INSERT INTO maintenance_alert_logs (id, record_id, client_id, alert_target, channel, message, delivery_status)
           VALUES (UUID(), ?, ?, 'ERP Team', 'In-App Auto', ?, 'Logged')`,
          [rec.id, rec.client_id, msg]
        );
        await pool.query('UPDATE domain_hosting_records SET last_team_alert_at = NOW() WHERE id = ?', [rec.id]);
        teamAlertsCreated++;
      }

      // Auto-notify client if SMTP or WhatsApp webhook is configured and not notified in last 25 days
      const hasExternalAutomation =
        (process.env.SMTP_HOST && process.env.SMTP_USER && rec.client_email) ||
        process.env.WHATSAPP_WEBHOOK_URL;

      if (hasExternalAutomation) {
        const lastClientAt = rec.last_client_notified_at ? new Date(rec.last_client_notified_at) : null;
        const daysSinceClientAlert = lastClientAt
          ? (Date.now() - lastClientAt.getTime()) / (1000 * 60 * 60 * 24)
          : 999;

        if (daysSinceClientAlert >= 25) {
          const res = await tryExternalDispatch(rec, 'Auto', msg);
          if (res.autoDispatched) {
            await pool.query(
              `UPDATE domain_hosting_records SET last_client_notified_at = NOW(), client_notify_channel = 'Auto' WHERE id = ?`,
              [rec.id]
            );
            await pool.query(
              `INSERT INTO maintenance_alert_logs (id, record_id, client_id, alert_target, channel, message, delivery_status)
               VALUES (UUID(), ?, ?, 'Client', 'Auto', ?, 'Sent')`,
              [rec.id, rec.client_id, msg]
            );
            clientAlertsSent++;
          }
        }
      }
    }

    return { scanned: records.length, teamAlertsCreated, clientAlertsSent };
  } catch (err) {
    console.error('Maintenance alert scan error:', err.message);
    return { scanned: 0, teamAlertsCreated: 0, clientAlertsSent: 0, error: err.message };
  }
};

