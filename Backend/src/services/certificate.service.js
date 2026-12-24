import pool from '../models/db.js';
import { getRecipientGreetingName } from '../utils/recipientName.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { numberToIndianWords } from '../utils/numberToWords.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Helper to get Financial Year code (e.g., '2526' or '2627')
const getFinancialYearCode = (date = new Date()) => {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = d.getMonth() + 1; // 1 to 12
  const fyStart = month >= 4 ? year : year - 1;
  const fyEnd = (fyStart + 1) % 100;
  return `${String(fyStart).slice(2)}${String(fyEnd).padStart(2, '0')}`;
};

// Helper to compute next sequence safely even when prior records were deleted
const getNextSeqForPrefix = async (docType, prefixPattern) => {
  const [rows] = await pool.query(
    `SELECT certificate_number FROM certificates WHERE document_type = ? AND certificate_number LIKE ?`,
    [docType, prefixPattern]
  );
  let maxSeq = 0;
  for (const r of rows) {
    const lastPart = String(r.certificate_number || '').split('/').pop();
    const num = parseInt(lastPart, 10);
    if (!isNaN(num) && num > maxSeq) {
      maxSeq = num;
    }
  }
  return String(maxSeq + 1).padStart(2, '0');
};

// Helper to generate unique serial code
const generateCertNumber = async (docType, domain, issueDate = new Date(), recipientType = 'Employee') => {
  const fyCode = getFinancialYearCode(issueDate);
  const seriesPrefix = recipientType === 'Intern' ? 'HRI' : 'HRE';

  const prefixMap = {
    'Offer Letter': `HRE${fyCode}/OFFER/`,
    'Appraisal Letter': `HRE${fyCode}/APPRAISAL/`,
    'Experience Letter': `HRE${fyCode}/EXPERIENCE/`,
    'Employment Letter': `HRE${fyCode}/EMPLOYMENT/`,
    'Internship Offer Letter': `HRI${fyCode}/OFFER/`,
    'Internship Experience Letter': `HRI${fyCode}/EXPERIENCE/`,
    'Memo': `${seriesPrefix}${fyCode}/MEMO/`,
    'Appreciation Letter': `${seriesPrefix}${fyCode}/APP/`,
    'Termination Letter': `${seriesPrefix}${fyCode}/TER/`,
    'Salary Slip': `HRE${fyCode}/PAYSLIP/`
  };

  if (prefixMap[docType]) {
    const prefix = prefixMap[docType];
    const nextSeq = await getNextSeqForPrefix(docType, `${prefix}%`);
    return `${prefix}${nextSeq}`;
  }

  const prefix = docType === 'Appointment Letter' 
    ? 'HZ-APPT' 
    : (docType === 'Internship Certificate' ? 'HZ-INT' : (docType === 'Experience Letter' ? 'HZ-EXP' : 'HZ-DOC'));
  const domainCode = (domain && typeof domain === 'string' && domain.length >= 2) ? domain.substring(0, 2).toUpperCase() : 'HS';
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${domainCode}-${randomNum}`;
};

// 1. Create / Issue a Certificate or Official Document
export const createCertificate = async (data, userId) => {
  const {
    employee_id = null,
    candidate_name,
    candidate_email = null,
    candidate_phone = null,
    address = null,
    subject = null,
    observation = null,
    document_type,
    course_or_domain,
    start_date = null,
    end_date = null,
    issue_date = new Date().toISOString().slice(0, 10),
    stipend = null,
    annual_ctc = null,
    probation_months = 6,
    experience_years = 3,
    reporting_location = 'Sandhurst Road (Mumbai City), India',
    roles_responsibilities = null,
    performance_rating = 'Excellent',
    salary_slip_data = null,
    recipient_type = 'Employee'
  } = data;

  // Auto-route Intern vs Staff if selected under general type
  let effectiveDocType = document_type;
  let resolvedRecipientType = recipient_type === 'Intern' ? 'Intern' : 'Employee';
  if (employee_id) {
    const [empRows] = await pool.query('SELECT id, type, name, address, city, salary_monthly FROM employees WHERE id = ?', [employee_id]);
    if (empRows.length > 0) {
      const emp = empRows[0];
      if (emp.type === 'Intern') {
        resolvedRecipientType = 'Intern';
        if (effectiveDocType === 'Offer Letter') {
          effectiveDocType = 'Internship Offer Letter';
        } else if (effectiveDocType === 'Experience Letter') {
          effectiveDocType = 'Internship Experience Letter';
        }
      } else {
        resolvedRecipientType = 'Employee';
      }
    }
  }

  if (effectiveDocType === 'Salary Slip') {
    const [staffRows] = employee_id
      ? await pool.query('SELECT type FROM employees WHERE id = ?', [employee_id])
      : [[]];
    if (!staffRows.length || staffRows[0].type !== 'Full-time') {
      const error = new Error('Salary Slips can only be issued to a selected full-time core employee.');
      error.statusCode = 400;
      error.code = 'SALARY_SLIP_CORE_STAFF_ONLY';
      throw error;
    }
    resolvedRecipientType = 'Employee';
  }

  const normalizeSalarySlip = (input) => {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      const error = new Error('Salary period, paid days, and salary components are required for a Salary Slip.');
      error.statusCode = 400;
      error.code = 'SALARY_SLIP_DATA_REQUIRED';
      throw error;
    }
    const amount = (key) => {
      const value = Number(input[key]);
      if (!Number.isFinite(value) || value < 0) {
        const error = new Error(`Salary Slip field '${key}' must be a non-negative amount.`);
        error.statusCode = 400;
        error.code = 'INVALID_SALARY_SLIP_DATA';
        throw error;
      }
      return Math.round(value * 100) / 100;
    };
    const period = String(input.salary_period || '');
    const paidDays = Number(input.paid_days);
    const lopDays = Number(input.lop_days ?? 0);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || !Number.isFinite(paidDays) || paidDays < 0 || paidDays > 31 || !Number.isFinite(lopDays) || lopDays < 0 || lopDays > 31) {
      const error = new Error('Enter a valid salary month, paid days, and LOP days (0 to 31).');
      error.statusCode = 400;
      error.code = 'INVALID_SALARY_SLIP_DATA';
      throw error;
    }
    const basic = amount('basic');
    const da = amount('da');
    const hra = amount('hra');
    const medical = amount('medical');
    const professionalTax = amount('professional_tax');
    const gross = basic + da + hra + medical;
    const deductions = professionalTax;
    if (gross <= 0 || deductions > gross) {
      const error = new Error('Earnings must be greater than zero and cannot be lower than total deductions.');
      error.statusCode = 400;
      error.code = 'INVALID_SALARY_SLIP_TOTALS';
      throw error;
    }
    return {
      salary_period: period,
      paid_days: Math.round(paidDays * 100) / 100,
      lop_days: Math.round(lopDays * 100) / 100,
      basic, da, hra, medical, professional_tax: professionalTax,
      gross: Math.round(gross * 100) / 100,
      total_deductions: Math.round(deductions * 100) / 100,
      net_payable: Math.round((gross - deductions) * 100) / 100
    };
  };
  const normalizedSalarySlip = effectiveDocType === 'Salary Slip' ? normalizeSalarySlip(salary_slip_data) : null;

  // Calculate annual CTC if missing but stipend/monthly salary exists
  let computedCtc = annual_ctc ? Number(annual_ctc) : null;
  if (!computedCtc && stipend) {
    computedCtc = Number(stipend) * 12;
  }
  if (!computedCtc && effectiveDocType === 'Offer Letter') {
    computedCtc = 720000.00; // Standard baseline CTC fallback
  }

  const certificate_number = await generateCertNumber(effectiveDocType, course_or_domain, issue_date, resolvedRecipientType);

  const defaultRoles = 'to manage digital projects such as websites, web applications, software’s, by ensuring structure planning and timely delivery across all project phases. Maintained project documentation and progress tracking, ensuring alignment across teams and stakeholders.';

  // Ensure valid issued_by user
  let effectiveUserId = userId;
  const [validUser] = await pool.query('SELECT id FROM users WHERE id = ?', [effectiveUserId]);
  if (!validUser || validUser.length === 0) {
    const [uRows] = await pool.query('SELECT id FROM users LIMIT 1');
    effectiveUserId = uRows[0]?.id || null;
  }

  await pool.query(
    `INSERT INTO certificates 
      (employee_id, certificate_number, candidate_name, candidate_email, candidate_phone, address, subject, observation, salary_slip_data, document_type, course_or_domain, start_date, end_date, issue_date, stipend, annual_ctc, probation_months, experience_years, reporting_location, roles_responsibilities, performance_rating, issued_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      employee_id || null,
      certificate_number,
      candidate_name,
      candidate_email || null,
      candidate_phone || null,
      address || null,
      subject || null,
      observation || null,
      normalizedSalarySlip ? JSON.stringify(normalizedSalarySlip) : null,
      effectiveDocType,
      course_or_domain,
      start_date || null,
      end_date || null,
      issue_date,
      stipend || null,
      computedCtc,
      probation_months || 6,
      experience_years || 3,
      reporting_location || 'Sandhurst Road (Mumbai City), India',
      roles_responsibilities || defaultRoles,
      performance_rating || 'Excellent',
      effectiveUserId
    ]
  );

  const [row] = await pool.query('SELECT * FROM certificates WHERE certificate_number = ?', [certificate_number]);
  return row[0];
};

// 2. Get All Issued Certificates
export const getCertificates = async ({ document_type, search, employee_id } = {}) => {
  let query = `
    SELECT c.*, u.full_name as issued_by_name, e.employee_code, e.department, e.type as employee_type
    FROM certificates c
    LEFT JOIN users u ON c.issued_by = u.id
    LEFT JOIN employees e ON c.employee_id = e.id
    WHERE 1=1
  `;
  const params = [];

  if (employee_id) {
    query += ' AND c.employee_id = ?';
    params.push(employee_id);
  }

  if (document_type && document_type !== 'All Documents') {
    query += ' AND c.document_type = ?';
    params.push(document_type);
  }

  if (search) {
    query += ' AND (c.candidate_name LIKE ? OR c.certificate_number LIKE ? OR c.course_or_domain LIKE ?)';
    const searchVal = `%${search}%`;
    params.push(searchVal, searchVal, searchVal);
  }

  query += ' ORDER BY c.created_at DESC';

  const [rows] = await pool.query(query, params);
  return rows;
};

// 3. Get Certificate Details by ID
export const getCertificateById = async (id) => {
  const [rows] = await pool.query(
    `SELECT c.*, u.full_name as issued_by_name, e.employee_code, e.department, e.type as employee_type, e.address as emp_address, e.city as emp_city
     FROM certificates c
     LEFT JOIN users u ON c.issued_by = u.id
     LEFT JOIN employees e ON c.employee_id = e.id
     WHERE c.id = ?`,
    [id]
  );

  if (rows.length === 0) {
    const error = new Error('Certificate not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  return rows[0];
};

// Update editable document details while preserving the original verification serial.
export const updateCertificate = async (id, data) => {
  const editableFields = [
    'employee_id', 'candidate_name', 'candidate_email', 'candidate_phone', 'address',
    'subject', 'observation', 'course_or_domain', 'start_date', 'end_date', 'issue_date',
    'stipend', 'annual_ctc', 'probation_months', 'experience_years', 'reporting_location',
    'roles_responsibilities', 'performance_rating', 'salary_slip_data'
  ];
  const fields = editableFields.filter((field) => Object.hasOwn(data, field));

  if (fields.length === 0) {
    const error = new Error('No editable document details were provided');
    error.statusCode = 400;
    error.code = 'VALIDATION_ERROR';
    throw error;
  }

  const [existing] = await pool.query('SELECT id, document_type, employee_id FROM certificates WHERE id = ?', [id]);
  if (existing.length === 0) {
    const error = new Error('Certificate or document not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (existing[0].document_type === 'Salary Slip') {
    const salaryEmployeeId = Object.hasOwn(data, 'employee_id') ? data.employee_id : existing[0].employee_id;
    if (!salaryEmployeeId) {
      const error = new Error('A Salary Slip must remain linked to a core employee.');
      error.statusCode = 400;
      error.code = 'SALARY_SLIP_CORE_STAFF_ONLY';
      throw error;
    }
    const [staffRows] = await pool.query('SELECT type FROM employees WHERE id = ?', [salaryEmployeeId]);
    if (!staffRows.length || staffRows[0].type !== 'Full-time') {
      const error = new Error('Salary Slips can only be issued to a full-time core employee.');
      error.statusCode = 400;
      error.code = 'SALARY_SLIP_CORE_STAFF_ONLY';
      throw error;
    }
    if (!Object.hasOwn(data, 'salary_slip_data')) {
      const error = new Error('Salary Slip payroll details are required when updating this document.');
      error.statusCode = 400;
      error.code = 'SALARY_SLIP_DATA_REQUIRED';
      throw error;
    }
    const raw = data.salary_slip_data;
    let parsed;
    try { parsed = typeof raw === 'string' ? JSON.parse(raw) : raw; }
    catch { throw Object.assign(new Error('Salary Slip data could not be read. Please reopen and correct the salary details.'), { statusCode: 400, code: 'INVALID_SALARY_SLIP_DATA' }); }
    const amount = (key) => {
      const value = Number(parsed?.[key]);
      if (!Number.isFinite(value) || value < 0) throw Object.assign(new Error(`Invalid Salary Slip amount: ${key}.`), { statusCode: 400, code: 'INVALID_SALARY_SLIP_DATA' });
      return Math.round(value * 100) / 100;
    };
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(parsed?.salary_period || ''))) {
      throw Object.assign(new Error('Enter a valid salary month.'), { statusCode: 400, code: 'INVALID_SALARY_SLIP_DATA' });
    }
    const paidDays = Number(parsed.paid_days);
    const lopDays = Number(parsed.lop_days ?? 0);
    if (!Number.isFinite(paidDays) || paidDays < 0 || paidDays > 31 || !Number.isFinite(lopDays) || lopDays < 0 || lopDays > 31) {
      throw Object.assign(new Error('Paid days and LOP days must be between 0 and 31.'), { statusCode: 400, code: 'INVALID_SALARY_SLIP_DATA' });
    }
    const basic = amount('basic'); const da = amount('da'); const hra = amount('hra');
    const medical = amount('medical'); const professionalTax = amount('professional_tax');
    const gross = basic + da + hra + medical;
    if (gross <= 0 || professionalTax > gross) {
      throw Object.assign(new Error('Earnings must be greater than zero and cannot be lower than total deductions.'), { statusCode: 400, code: 'INVALID_SALARY_SLIP_TOTALS' });
    }
    data.salary_slip_data = JSON.stringify({ salary_period: parsed.salary_period, paid_days: paidDays, lop_days: lopDays, basic, da, hra, medical, professional_tax: professionalTax, gross, total_deductions: professionalTax, net_payable: gross - professionalTax });
  }

  const values = fields.map((field) => {
    const value = data[field];
    if (field === 'candidate_name' || field === 'course_or_domain') return String(value || '').trim();
    return value === '' || value === undefined ? null : value;
  });

  if (!values[fields.indexOf('candidate_name')] && fields.includes('candidate_name')) {
    const error = new Error('Candidate name cannot be empty');
    error.statusCode = 400;
    error.code = 'VALIDATION_ERROR';
    throw error;
  }
  if (!values[fields.indexOf('course_or_domain')] && fields.includes('course_or_domain')) {
    const error = new Error('Role or specialization cannot be empty');
    error.statusCode = 400;
    error.code = 'VALIDATION_ERROR';
    throw error;
  }

  const assignments = fields.map((field) => `${field} = ?`).join(', ');
  await pool.query(`UPDATE certificates SET ${assignments} WHERE id = ?`, [...values, id]);
  return getCertificateById(id);
};

// 4. Public Verification Endpoint
export const verifyCertificate = async (certificateNumber) => {
  const [rows] = await pool.query(
    'SELECT certificate_number, candidate_name, document_type, course_or_domain, issue_date, status FROM certificates WHERE certificate_number = ?',
    [certificateNumber]
  );

  if (rows.length === 0) {
    return { verified: false, message: 'Invalid certificate or document number' };
  }

  return { verified: true, data: rows[0] };
};

// 5. Delete an Issued Certificate or Document
export const deleteCertificate = async (id) => {
  const [existing] = await pool.query(
    'SELECT id, certificate_number, candidate_name, document_type FROM certificates WHERE id = ?',
    [id]
  );

  if (existing.length === 0) {
    const error = new Error('Certificate or document not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  await pool.query('DELETE FROM certificates WHERE id = ?', [id]);
  return {
    success: true,
    message: `${existing[0].document_type} (${existing[0].certificate_number}) deleted successfully`,
    data: existing[0]
  };
};

// Helper: Salary Breakdown for Annexure I
const calculateSalaryBreakdown = (annualCtc) => {
  const yearlyGross = Math.round(annualCtc);
  const monthlyGross = Math.round(yearlyGross / 12);

  // Hertzsoft HR ratios matching authentic template
  const monthlyBasic = Math.round(monthlyGross * (35000 / 60000));
  const yearlyBasic = monthlyBasic * 12;

  const monthlyDa = Math.round(monthlyGross * (5280 / 60000));
  const yearlyDa = monthlyDa * 12;

  const monthlyHra = Math.round(monthlyGross * (15824 / 60000));
  const yearlyHra = monthlyHra * 12;

  const monthlyMed = Math.max(0, monthlyGross - (monthlyBasic + monthlyDa + monthlyHra));
  const yearlyMed = Math.max(0, yearlyGross - (yearlyBasic + yearlyDa + yearlyHra));

  const monthlyPt = 200;
  const yearlyPt = 2500;

  const monthlyNet = monthlyGross - monthlyPt;
  const yearlyNet = yearlyGross - yearlyPt;

  return {
    monthlyGross, yearlyGross,
    monthlyBasic, yearlyBasic,
    monthlyDa, yearlyDa,
    monthlyHra, yearlyHra,
    monthlyMed, yearlyMed,
    monthlyPt, yearlyPt,
    monthlyNet, yearlyNet
  };
};

const escapeCertificateHtml = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const parseCertificateRoleLines = (text, ignoredFallback = '') => {
  if (!text || text.trim() === ignoredFallback.trim()) return [];
  return String(text)
    .split(/\r?\n/)
    .map((line) => line.replace(/^[•\-*]\s*/, '').trim())
    .filter(Boolean);
};

const formatCertificateRolesBlock = (rawText, { fallbackText = '', ignoreText = '' } = {}) => {
  const cleaned =
    rawText && rawText.trim() && rawText.trim() !== ignoreText.trim()
      ? rawText.trim()
      : fallbackText;
  if (!cleaned) return { isEmpty: true, useBullets: false, items: [], text: '' };
  const items = parseCertificateRoleLines(cleaned, '');
  const useBullets = items.length > 1 || /^\s*[•\-*]\s+/.test(cleaned);
  return { isEmpty: false, useBullets, items, text: cleaned };
};

// In-memory cache for high-resolution assets
let cachedStamp = null;
const getStampBase64 = () => {
  if (cachedStamp) return cachedStamp;
  try {
    const candidates = [
      path.resolve(__dirname, '../assets/hertzsoft-stamp-signature.png'),
      path.resolve(process.cwd(), 'Backend/src/assets/hertzsoft-stamp-signature.png'),
      path.resolve(process.cwd(), 'src/assets/hertzsoft-stamp-signature.png'),
      path.resolve(process.cwd(), '../Backend/src/assets/hertzsoft-stamp-signature.png'),
      path.resolve(process.cwd(), 'frontend/public/images/hertzsoft-stamp-signature.png'),
      path.resolve(process.cwd(), '../frontend/public/images/hertzsoft-stamp-signature.png')
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        cachedStamp = `data:image/png;base64,${fs.readFileSync(p).toString('base64')}`;
        return cachedStamp;
      }
    }
  } catch (err) {
    console.warn('Could not read stamp image file:', err.message);
  }
  return '';
};

const getSaqibStampBase64 = () => {
  try {
    const candidates = [
      path.resolve(__dirname, '../assets/hertzsoft-saqib-stamp-signature.png'),
      path.resolve(process.cwd(), 'Backend/src/assets/hertzsoft-saqib-stamp-signature.png'),
      path.resolve(process.cwd(), 'src/assets/hertzsoft-saqib-stamp-signature.png'),
      path.resolve(process.cwd(), '../Backend/src/assets/hertzsoft-saqib-stamp-signature.png'),
      path.resolve(process.cwd(), 'frontend/public/images/hertzsoft-saqib-stamp-signature.png'),
      path.resolve(process.cwd(), '../frontend/public/images/hertzsoft-saqib-stamp-signature.png')
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        return `data:image/png;base64,${fs.readFileSync(p).toString('base64')}`;
      }
    }
  } catch (err) {
    console.warn('Could not read Saqib stamp image file:', err.message);
  }
  return '';
};

const getLetterheadBgBase64 = () => {
  try {
    const candidates = [
      path.resolve(__dirname, '../assets/hertzsoft-letterhead-bg.jpg'),
      path.resolve(process.cwd(), 'Backend/src/assets/hertzsoft-letterhead-bg.jpg'),
      path.resolve(process.cwd(), 'src/assets/hertzsoft-letterhead-bg.jpg'),
      path.resolve(process.cwd(), '../Backend/src/assets/hertzsoft-letterhead-bg.jpg'),
      path.resolve(process.cwd(), 'frontend/public/images/hertzsoft-letterhead-bg.jpg'),
      path.resolve(process.cwd(), '../frontend/public/images/hertzsoft-letterhead-bg.jpg')
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        return `data:image/jpeg;base64,${fs.readFileSync(p).toString('base64')}`;
      }
    }
  } catch (err) {
    console.warn('Could not read letterhead bg file:', err.message);
  }
  return '';
};

let cachedHertzsoftLogo = null;
const getHertzsoftLogoBase64 = () => {
  if (cachedHertzsoftLogo) return cachedHertzsoftLogo;
  try {
    const candidates = [
      path.resolve(__dirname, '../../../frontend/public/logo.svg'),
      path.resolve(process.cwd(), 'frontend/public/logo.svg'),
      path.resolve(process.cwd(), '../frontend/public/logo.svg')
    ];
    for (const candidate of candidates) {
      if (!fs.existsSync(candidate)) continue;
      const svg = fs.readFileSync(candidate, 'utf8')
        .replace(/<\?xml[^>]*\?>/i, '')
        .replace(/<!DOCTYPE[\s\S]*?\]>/i, '')
        .replace(/<sfw\b[\s\S]*?<\/sfw>/i, '')
        .replace(/\s+xmlns:(?:x|i|graph)="[^"]*"/g, '')
        .replace(/\s+xmlns:xlink="[^"]*"/g, '');
      cachedHertzsoftLogo = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
      return cachedHertzsoftLogo;
    }
  } catch (err) {
    console.warn('Could not read Hertzsoft logo:', err.message);
  }
  return '';
};

// Helper to format date cleanly
const formatLongDate = (dateVal) => {
  if (!dateVal) return '';
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return String(dateVal);
  return d.toLocaleDateString('en-US', {
    month: 'long',
    day: '2-digit',
    year: 'numeric'
  });
};

// Helper to format currency
const formatInr = (num) => {
  return Number(num).toLocaleString('en-IN');
};

// 5. HTML Preview Template Generator
export const getCertificateHtml = async (id) => {
  const cert = await getCertificateById(id);
  const letterheadBg = getLetterheadBgBase64();
  const stampSrc = getStampBase64();
  const saqibStampSrc = getSaqibStampBase64();
  const issueDateStr = formatLongDate(cert.issue_date);
  const joiningDateStr = formatLongDate(cert.start_date || cert.issue_date);
  const ctcAmount = cert.annual_ctc ? Number(cert.annual_ctc) : 720000;
  const formattedCtc = formatInr(ctcAmount);
  const salary = calculateSalaryBreakdown(ctcAmount);

  // Gender and Pronoun helpers
  const isFemale = /^(ms\.?|mrs\.?|miss)\s+/i.test(cert.candidate_name) || /\b(muniza|muneeza|fatima|aisha|priya|pooja|sneha|anjali|neha|priyanka|riya|tanvi)\b/i.test(cert.candidate_name);
  const genderHonorific = isFemale ? 'Ms.' : 'Mr.';
  const genderHonorificUpper = isFemale ? 'MS.' : 'MR.';
  const pronounSubject = isFemale ? 'She' : 'He';
  const pronounSubjectLower = isFemale ? 'she' : 'he';
  const pronounPossessive = isFemale ? 'her' : 'his';
  const pronounObject = isFemale ? 'her' : 'him';
  const cleanCandidateName = cert.candidate_name.replace(/^(mr\.?|ms\.?|mrs\.?|miss)\s+/i, '').trim();

  // Format address into 3-4 clean lines
  let fullAddress = cert.address || cert.emp_address || '60, Tandel Street North, Badrunnisa, Bldg,\n1st Floor, Flat No. 13, Siddhi Mohalla,\nDongri, Mumbai: 400 009';
  let addressHtml = '';
  if (fullAddress.includes('\n')) {
    addressHtml = fullAddress.split('\n').map(l => l.trim()).filter(Boolean).join('<br>');
  } else {
    const parts = fullAddress.split(',').map(s => s.trim()).filter(Boolean);
    if (parts.length <= 3) {
      addressHtml = parts.join(',<br>');
    } else {
      const line1 = parts.slice(0, 2).join(', ');
      const line2 = parts.slice(2, 4).join(', ');
      const line3 = parts.slice(4).join(', ');
      addressHtml = [line1, line2, line3].filter(Boolean).join(',<br>');
    }
  }
  const singleLineAddress = fullAddress.replace(/\n+/g, ', ');
  const defaultRoles = 'to manage digital projects such as websites, web applications, software’s, by ensuring structure planning and timely delivery across all project phases. Maintained project documentation and progress tracking, ensuring alignment across teams and stakeholders.';
  const isInternRecipient = cert.employee_type === 'Intern' || String(cert.certificate_number || '').startsWith('HRI');
  const renderRichDetails = (rawText, fallbackParagraph, bulletIntro = '') => {
    const block = formatCertificateRolesBlock(rawText, { ignoreText: defaultRoles });
    if (block.isEmpty) {
      return `<p class="p-indent">${fallbackParagraph}</p>`;
    }
    if (block.useBullets && block.items.length > 0) {
      return `${bulletIntro ? `<p class="p-indent">${bulletIntro}</p>` : ''}
            <ul class="bullet-list" style="margin-top: 2px;">
              ${block.items.map((item) => `<li>${escapeCertificateHtml(item)}</li>`).join('\n              ')}
            </ul>`;
    }
    return `<p class="p-indent">${escapeCertificateHtml(block.text)}</p>`;
  };

  // Shared CSS for all official Hertzsoft letterhead documents
  const sharedDocumentStyles = `
    @import url('https://fonts.googleapis.com/css2?family=Lato:ital,wght@0,300;0,400;0,700;0,900;1,400;1,700&display=swap');

    @page {
      size: A4 portrait;
      margin: 0;
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      padding: 30px 0;
      background-color: #cbd5e1;
      font-family: 'Lato', 'Calibri', 'Segoe UI', Arial, sans-serif;
      color: #000000;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .page {
      width: 210mm;
      height: 297mm;
      min-height: 297mm;
      max-height: 297mm;
      margin: 0 auto 35px auto;
      background-color: #ffffff;
      position: relative;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
      page-break-after: always;
      page-break-inside: avoid;
      overflow: hidden;
    }

    .letterhead-bg {
      position: absolute;
      top: 0;
      left: 0;
      width: 210mm;
      height: 297mm;
      object-fit: fill;
      z-index: 0;
      pointer-events: none;
    }

    .page-content {
      position: relative;
      z-index: 1;
      padding: 44mm 18mm 25mm 18mm;
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      height: 100%;
      box-sizing: border-box;
      font-size: 12.6px;
      line-height: 1.4;
      color: #000000;
      text-align: left;
      overflow-wrap: break-word;
      word-break: normal;
    }

    .p-indent {
      text-indent: 0;
      margin: 0 0 7px 0;
    }

    p {
      margin: 0 0 7px 0;
    }

    .page-content p,
    .page-content li {
      text-align: justify;
      text-justify: inter-word;
      text-align-last: left;
      text-indent: 0;
      overflow-wrap: break-word;
    }

    .page-content .meta-row,
    .page-content .candidate-address-box,
    .page-content .acceptance-note,
    .page-content .no-justify {
      text-align: left !important;
      text-align-last: left !important;
    }

    .meta-row {
      display: flex;
      justify-content: space-between;
      font-weight: 700;
      font-size: 13.5px;
      margin-bottom: 11px;
      color: #000000;
    }

    /* Keep the first offer letter's reference and recipient below the printed letterhead artwork. */
    .offer-letter-first-page .meta-row {
      margin-top: 8mm;
    }

    .candidate-address-box {
      font-size: 12.8px;
      line-height: 1.35;
      margin-bottom: 10px;
      color: #000000;
    }

    .subject-heading {
      font-size: 13.8px;
      font-weight: 700;
      text-align: center !important;
      margin: 9px 0;
      color: #000000;
    }

    .clause-heading {
      font-size: 15.5px;
      font-weight: 800;
      text-align: center !important;
      letter-spacing: 0.5px;
      margin: 0 0 12px 0;
      color: #000000;
    }

    .bullet-list {
      margin: 2px 0 8px 20px;
      padding: 0;
    }

    .bullet-list li {
      margin-bottom: 3.5px;
      line-height: 1.38;
    }

    .acceptance-section {
      margin-top: auto;
      padding-top: 8px;
      padding-bottom: 2mm;
    }

    .acceptance-note {
      margin: 0 0 8px 0;
      font-size: 12.6px;
      line-height: 1.4;
      color: #000000;
    }

    .acceptance-sign-grid {
      display: flex;
      align-items: flex-end;
      width: 100%;
    }

    .candidate-sign-space {
      width: 82%;
      height: 9mm;
      border-bottom: 1px solid #000000;
      margin-bottom: 2mm;
    }

    .candidate-sign-col {
      margin-left: 6mm;
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-end;
      min-width: 200px;
    }

    .acceptance-section .candidate-sign-col,
    .acceptance-section .meta-sign-col {
      min-height: 16mm;
    }

    .annexure-acceptance-sign-grid {
      min-height: 20mm;
      margin-top: 10mm !important;
    }

    .annexure-acceptance-sign-grid .candidate-sign-col,
    .annexure-acceptance-sign-grid .meta-sign-col {
      min-height: 20mm;
    }

    .candidate-sign-name {
      font-weight: 700;
      font-size: 13px;
      color: #000000;
      text-align: center;
      margin-bottom: 4px;
      line-height: 1.3;
    }

    .candidate-sign-label {
      font-size: 12.5px;
      color: #000000;
      text-align: center;
      line-height: 1.3;
    }

    .meta-sign-col {
      margin-left: auto;
      margin-right: 28mm;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      min-width: 160px;
    }

    .sign-meta-row {
      font-size: 13px;
      line-height: 1.3;
      color: #000000;
      display: flex;
      align-items: flex-end;
      margin-bottom: 5px;
    }

    .sign-meta-row strong {
      font-weight: 700;
      margin-right: 5px;
    }

    .sign-underline {
      display: inline-block;
      width: 28mm;
      border-bottom: 1.2px solid #000000;
      height: 1px;
      margin-bottom: 2px;
    }

    .letterhead-footer-address {
      position: absolute;
      bottom: 5.5mm;
      right: 18mm;
      text-align: right;
      color: #ffffff;
      z-index: 2;
      pointer-events: none;
      font-family: 'Lato', 'Calibri', 'Segoe UI', Arial, sans-serif;
    }

    .page-number-footer {
      position: absolute;
      bottom: 21mm;
      left: 0;
      right: 0;
      text-align: center;
      font-size: 13px;
      font-weight: 500;
      color: #000000;
      z-index: 2;
      pointer-events: none;
    }

    .footer-addr-title {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 5px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.8px;
      margin-bottom: 2px;
      line-height: 1;
    }

    .footer-pin-icon {
      width: 13px;
      height: 13px;
      fill: #ffffff;
    }

    .footer-company-title {
      font-size: 11.5px;
      font-weight: 800;
      letter-spacing: 0.4px;
      margin-bottom: 2px;
      line-height: 1.2;
    }

    .footer-address-desc {
      font-size: 10px;
      font-weight: 400;
      opacity: 0.95;
      line-height: 1.2;
    }

    .ceo-stamp-img {
      height: 48px;
      display: block;
      margin: 2px 0;
    }

    /* Annexure Tables */
    .annexure-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
      margin: 14px 0;
    }

    .annexure-table th, .annexure-table td {
      border: 1px solid #000000;
      padding: 7px 10px;
    }

    .annexure-table th {
      background-color: #2b7bb9;
      color: #ffffff;
      font-weight: 700;
      text-align: left;
    }

    .annexure-table th.text-center, .annexure-table td.text-center {
      text-align: center;
    }

    .annexure-table th.text-right, .annexure-table td.text-right {
      text-align: right;
    }

    .annexure-table .bg-gray-sub {
      background-color: #f1f5f9;
      font-weight: 700;
    }

    .checkbox-item {
      margin-bottom: 5px;
      display: flex;
      align-items: flex-start;
      gap: 6px;
    }

    @media print {
      html, body {
        background: none !important;
        background-color: #ffffff !important;
        padding: 0 !important;
        margin: 0 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .page {
        margin: 0 !important;
        box-shadow: none !important;
        width: 210mm !important;
        height: 297mm !important;
        min-height: 297mm !important;
        max-height: 297mm !important;
        overflow: hidden !important;
        position: relative !important;
        break-after: page !important;
        page-break-after: always !important;
        break-inside: avoid !important;
        page-break-inside: avoid !important;
      }
      .page:last-child {
        break-after: auto !important;
        page-break-after: auto !important;
      }
      .letterhead-bg {
        width: 210mm !important;
        height: 297mm !important;
      }
      body.print-on-physical-letterhead .letterhead-bg,
      body.print-on-physical-letterhead .letterhead-footer-address,
      body.print-on-physical-letterhead .page-number-footer {
        display: none !important;
      }
      body.print-on-physical-letterhead .page-content {
        padding-top: 44mm !important;
        padding-bottom: 25mm !important;
      }
    }
  `;

  const footerOfficeAddressHtml = `
    <div class="letterhead-footer-address">
      <div class="footer-addr-title">
        <svg class="footer-pin-icon" viewBox="0 0 24 24">
          <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
        </svg>
        <span>ADDRESS:</span>
      </div>
      <div class="footer-company-title">HERTZSOFT TECHNOLOGIES PRIVATE LIMITED</div>
      <div class="footer-address-desc">Office No. 105, 1st Floor, Al-Ameer Tower, Jail Road (S), Dongri X Lane, Mumbai: 400 009</div>
    </div>
  `;

  if (cert.document_type === 'Salary Slip') {
    const rawSalary = cert.salary_slip_data;
    let pay = {};
    try { pay = typeof rawSalary === 'string' ? JSON.parse(rawSalary) : (rawSalary || {}); } catch { pay = {}; }
    const [periodYear, periodMonth] = String(pay.salary_period || '').split('-').map(Number);
    const salaryMonth = periodYear && periodMonth ? new Date(periodYear, periodMonth - 1, 1).toLocaleDateString('en-IN', { month: 'long' }) : 'Salary Period Not Set';
    const employeeName = escapeCertificateHtml(cert.candidate_name || 'Employee');
    const employeeId = escapeCertificateHtml(cert.employee_code || '-');
    const designation = escapeCertificateHtml(cert.course_or_domain || '-');
    const joiningDate = cert.start_date ? formatLongDate(cert.start_date) : '-';
    const payDate = formatLongDate(cert.issue_date);
    const [employeeRows] = cert.employee_id ? await pool.query('SELECT account_number FROM employees WHERE id = ?', [cert.employee_id]) : [[]];
    const accountNumber = escapeCertificateHtml(employeeRows[0]?.account_number || '-');
    const hertzsoftLogo = getHertzsoftLogoBase64();
    const formatSalaryAmount = (amount) => Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const rupee = String.fromCharCode(8377);
    const money = (amount) => rupee + formatSalaryAmount(amount);
    const gross = Number(pay.gross || 0);
    const totalDeductions = Number(pay.total_deductions || 0);
    const netPayable = Number(pay.net_payable || 0);
    const monthHeading = 'Payslip for the month of ' + salaryMonth;
    return '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Salary Slip - ' + employeeName + ' - ' + salaryMonth + '</title><style>' +
      sharedDocumentStyles +
      '.salary-slip .page-content { padding:45mm 18mm 27mm; font-size:11px; line-height:1.3; }' +
      '.salary-branding { min-height:21mm; display:flex; align-items:flex-start; justify-content:space-between; gap:8mm; margin:0 0 3mm; }' +
      '.salary-branding-left { display:flex; flex-direction:column; align-items:flex-start; }' +
      '.salary-logo { display:block; width:58mm; height:15mm; object-fit:contain; object-position:left top; }' +
      '.salary-company-contact { margin-top:1mm; color:#0072bc; font-size:9px; line-height:1.2; white-space:nowrap; }' +
      '.salary-document-title { color:#0878b9; font-size:22px; font-weight:400; letter-spacing:.4px; text-align:right; margin:0; white-space:nowrap; }' +
      '.salary-period { margin:0 0 13px; padding:5px 8px; text-align:center; color:#315c7c; border-top:1px solid #267bb7; border-bottom:1px solid #267bb7; font-size:13px; }' +
      '.employee-pay-summary { display:grid; grid-template-columns:1fr auto; gap:12px; align-items:center; margin-bottom:8px; }' +
      '.employee-pay-summary h2 { margin:0 0 7px; font-size:12px; color:#24415e; }' +
      '.employee-details { display:grid; grid-template-columns:1fr 1fr; gap:3px 14px; }' +
      '.employee-details p { margin:0; font-size:10.5px; text-align:left; }' +
      '.employee-net-pay { text-align:center; color:#14864b; min-width:125px; }' +
      '.employee-net-pay span { display:block; color:#315c7c; font-weight:700; font-size:11px; }' +
      '.employee-net-pay strong { display:block; font-size:20px; margin:4px 0; }' +
      '.attendance-line { display:flex; justify-content:flex-end; gap:20px; padding:5px 0 8px; font-weight:700; border-bottom:1px solid #d2dce5; }' +
      '.payroll-table,.net-pay-table { width:100%; border-collapse:collapse; table-layout:fixed; font-size:10.5px; } .payroll-table { margin-top:5px; }' +
      '.payroll-table th { background:#087ab8; color:#fff; text-align:center; padding:5px; }' +
      '.payroll-table td,.net-pay-table td { padding:5px 7px; border:1px solid #a8c3d7; }' +
      '.payroll-table td:nth-child(2),.payroll-table td:nth-child(4),.net-pay-table td:last-child { text-align:right; white-space:nowrap; }' +
      '.payroll-table .total-row { background:#dcebf7; font-weight:700; }' +
      '.net-pay-title { margin:9px 0 0; padding:5px 7px; text-align:center; font-weight:700; border:1px solid #a8c3d7; border-bottom:0; }' +
      '.net-pay-table td { border-top:0; } .net-pay-table .net-total { font-weight:700; }' +
      '.salary-words { margin-top:5px; text-align:center; font-size:9.5px; } .page-content .salary-note { margin-top:14px; text-align:center !important; text-align-last:center !important; font-size:9.5px; }' +
      '@media print { body { padding:0; background:#fff; } .page { box-shadow:none; margin:0; } }' +
      '</style></head><body><div class="page salary-slip">' +
      '<div class="page-content"><div class="salary-branding">' +
      '<div class="salary-branding-left">' +
      (hertzsoftLogo ? '<img src="' + hertzsoftLogo + '" class="salary-logo" alt="Hertzsoft" />' : '') +
      '<div class="salary-company-contact">www.hertzsoft.com | contact@hertzsoft.com | +91 86572 42757</div></div>' +
      '<div class="salary-document-title">PAY SLIP</div></div>' +
      '<p class="salary-period">' + escapeCertificateHtml(monthHeading) + '</p>' +
      '<section class="employee-pay-summary"><div><h2>Employee Pay Summary</h2><div class="employee-details">' +
      '<p><strong>Employee Name:</strong> ' + employeeName.toUpperCase() + '</p><p><strong>Employee ID:</strong> ' + employeeId + '</p>' +
      '<p><strong>Designation:</strong> ' + designation + '</p><p><strong>Date of Joining:</strong> ' + escapeCertificateHtml(joiningDate) + '</p>' +
      '<p><strong>Pay Date:</strong> ' + escapeCertificateHtml(payDate) + '</p><p><strong>Acc. No.:</strong> ' + accountNumber + '</p>' +
      '</div></div><div class="employee-net-pay"><span>Employee Net Pay</span><strong>' + rupee + ' ' + formatInr(netPayable) + '</strong></div></section>' +
      '<div class="attendance-line"><span>Paid Days: ' + escapeCertificateHtml(pay.paid_days ?? 0) + '</span><span>LOP Days: ' + escapeCertificateHtml(pay.lop_days ?? 0) + '</span></div>' +
      '<table class="payroll-table"><colgroup><col style="width:20%"><col style="width:16%"><col style="width:44%"><col style="width:20%"></colgroup>' +
      '<thead><tr><th>EARNINGS</th><th>AMOUNT</th><th>DEDUCTION</th><th>AMOUNT</th></tr></thead><tbody>' +
      '<tr><td>BASIC</td><td>' + money(pay.basic) + '</td><td>Professional Tax</td><td>' + money(pay.professional_tax) + '</td></tr>' +
      '<tr><td>DA</td><td>' + money(pay.da) + '</td><td></td><td></td></tr>' +
      '<tr><td>HRA</td><td>' + money(pay.hra) + '</td><td></td><td></td></tr>' +
      '<tr><td>Medical Allowance</td><td>' + money(pay.medical) + '</td><td></td><td></td></tr>' +
      '<tr class="total-row"><td>Gross Earning</td><td>' + money(gross) + '</td><td>Total Deductions</td><td>' + money(totalDeductions) + '</td></tr></tbody></table>' +
      '<div class="net-pay-title">NET PAY AMOUNT</div><table class="net-pay-table"><tbody>' +
      '<tr><td>Gross Earnings</td><td>' + rupee + ' ' + formatInr(gross) + '</td></tr><tr><td>Total Deductions</td><td>' + rupee + ' ' + formatInr(totalDeductions) + '</td></tr>' +
      '<tr class="net-total"><td>Total Net Payable</td><td>' + rupee + ' ' + formatInr(netPayable) + '</td></tr></tbody></table>' +
      '<div class="salary-words">Total Net Payable ' + rupee + ' ' + formatInr(netPayable) + ' (' + escapeCertificateHtml(numberToIndianWords(netPayable)) + ')</div>' +
      '<p class="salary-note">-- This is a computer-generated salary slip; therefore, a signature is not required. --</p></div></div></body></html>';
  }

  // 1. Offer Letter Template (9 Pages - 1:1 Pixel Identical with Authentic Letterhead)
  if (cert.document_type === 'Offer Letter') {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <title>Offer Letter - ${cert.candidate_name} - Hertzsoft Technologies</title>
        <style>
          ${sharedDocumentStyles}
        </style>
      </head>
      <body>

        <!-- PAGE 1: Offer cum Appointment Letter -->
        <div class="page offer-letter-first-page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div class="meta-row">
              <div>Ref No.: ${cert.certificate_number}</div>
              <div>Dated: ${issueDateStr}</div>
            </div>

            <div class="candidate-address-box">
              <strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong><br>
              ${addressHtml}
            </div>

            <div class="subject-heading">
              Sub: Offer cum Appointment as ${cert.course_or_domain}
            </div>

            <p><strong>${genderHonorific} ${cleanCandidateName},</strong></p>

            <p class="p-indent">Congratulations! Following your application and the subsequent selection process, we are thrilled to extend an offer for the position of <strong>${cert.course_or_domain}</strong> at Hertzsoft Technologies Pvt. Ltd.</p>

            <p class="p-indent">Your designation will be <strong>${cert.course_or_domain}</strong>. The location for your reporting will be ${cert.reporting_location || 'Sandhurst Road (Mumbai City), India'}, and your expected joining date is <strong>${joiningDateStr}</strong>.</p>

            <p class="p-indent">Your annual total compensation will be <strong>INR ${formattedCtc}</strong>. This amount may vary depending on individual and company performance. Please see Annexure I for in detail salary structure. Hertzsoft has considered a total of <strong>${cert.experience_years || 3} years of experience</strong> as relevant in this offer, which will be kept up to date in our records.</p>

            <p class="p-indent">Your appointment will be governed by the terms and conditions of employment presented in the <strong>Employment Agreement</strong>, as well as any rules, regulations, and practices currently in place at the time of employment.</p>

            <p><strong>Please note:</strong></p>
            <ul class="bullet-list">
              <li>This offer is contingent upon satisfactory professional reference checks and is valid for 15 Days from the date of the offer. Any extension shall be at the discretion of Hertzsoft and shall be communicated to you in writing.</li>
              <li>Before commencing employment with Hertzsoft, you must provide evidence of your right to work in India and any other documentation requested by Hertzsoft.</li>
            </ul>

            <div style="margin-top: 6px;">
              Sincerely,<br>
              ${stampSrc ? `<img src="${stampSrc}" class="ceo-stamp-img" alt="Official Stamp & Signature" />` : '<div style="height: 50px;"></div>'}
              <strong>TAHSEEN S. GHATTE</strong><br>
              Chief Executive Officer
            </div>

            <div class="acceptance-section">
              <p class="acceptance-note">I have read, understood, and accept the above-mentioned terms.</p>
              <div class="acceptance-sign-grid">
                <div class="candidate-sign-col">
                  <div class="candidate-sign-space"></div>
                  <div class="candidate-sign-name">${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</div>
                  <div class="candidate-sign-label">Signature</div>
                </div>
                <div class="meta-sign-col">
                  <div class="sign-meta-row"><strong>Place:</strong> Mumbai</div>
                  <div class="sign-meta-row"><strong>Date:</strong> <span class="sign-underline"></span></div>
                </div>
              </div>
            </div>
          </div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 2: Employment Agreement Preamble & Clauses 1-4a -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div class="clause-heading">EMPLOYMENT AGREEMENT</div>

            <p class="p-indent">This Employment Agreement ("Agreement") is hereby made, executed and entered into as of ${issueDateStr}, by and between <strong>M/S. HERTZSOFT TECHNOLOGIES PRIVATE LIMITED</strong>, a company incorporated under the Companies Act, 2013, with its current working office located at Office No. 105, 1st Floor, A-Wing, Al-Ameer Tower, Jail Road (S), Dongri, Mumbai: 400 009 (hereinafter referred to as "The Company"), and <strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong>, residing at ${singleLineAddress} (hereinafter referred to as "The Employee").</p>

            <p class="p-indent">WHEREAS the Company desires to offer employment to the Employee, and the employee desires to accept such employment upon the terms and conditions set forth herein.</p>

            <p class="p-indent">NOW, THEREFORE, in consideration of the mutual covenants contained herein, the parties agree as follows:</p>

            <p><strong>1) Appointment:</strong> You will be on probation for a period of ${cert.probation_months || 6} months. During the period of probation your progress will be reviewed periodically. On successful completion of the probation period, your services will be confirmed which will be intimated to you in writing.</p>

            <p><strong>2) Compensation:</strong></p>
            <div style="margin-left: 15px;">
              <p>a) The Employee's annual total compensation will amount to INR ${formattedCtc}. This figure may vary based on both individual and company performance. Please refer to Annexure I for further details.</p>
              <p>b) The Company shall deduct from The Employee's compensation payments the required amount for all present and future tax levies and social security legislations applicable in India and/or the place of posting. If The Employee receives any excess payments, they shall hold them in trust for the Company.</p>
              <p>c) The Employee's salary will undergo periodic review as per Company policy. Changes in compensation are at the discretion of the Company and will be contingent upon The Employee's effective performance and results during their employment, along with other relevant criteria.</p>
              <p>d) The Company is presently exempt from certain Acts, including the Provident Funds under Section 1.3 of The Employees’ Provident Funds and Miscellaneous Provisions Act, 1952, due to insufficient staffing levels. Any updates on applicability will be communicated to you in writing, if applicable.</p>
            </div>

            <p><strong>3) Work Location:</strong> The Employee's primary work location will be Office No. 105, 1st Floor, A-Wing, Al-Ameer Tower, Jail Road (S), Dongri, Mumbai: 400 009. However, the Company reserves the right to occasionally request The Employee to work remotely, as needed, in accordance with business needs or government directives.</p>

            <p><strong>4) Office Timings:</strong></p>
            <div style="margin-left: 15px;">
              <p>a) Throughout the Employment Term, The Employee is required to follow the standard working hours, usually eight (8) hours per day, excluding breaks, as per the regulations set forth by applicable laws.</p>
            </div>
          </div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 3: Employment Agreement Clauses 4b-9 -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div style="margin-left: 15px;">
              <p>The Company reserves the right to request The Employee to work extra hours or days, including weekends, as necessitated by project demands, business exigencies, or to fulfill responsibilities adequately, all within legal constraints. Any modifications to the employee's work schedule will be communicated to The Employee in advance.</p>
              <p>b) The Employee's work hours will be monitored by the Company through established systems and procedures, which are expected to be consistently adhered to by The Employee.</p>
            </div>

            ${(() => {
              const rolesBlock = formatCertificateRolesBlock(cert.roles_responsibilities, { fallbackText: defaultRoles });
              if (rolesBlock.useBullets && rolesBlock.items.length > 0) {
                return `<p><strong>5) Roles & Responsibilities:</strong> During the Employment Tenure, The Employee agrees to diligently perform the duties and responsibilities assigned by the Company. As a member of the team, your roles and responsibilities will include:</p>
            <ul class="bullet-list" style="margin-top: 2px;">
              ${rolesBlock.items.map((item) => `<li>${escapeCertificateHtml(item)}</li>`).join('\n              ')}
            </ul>
            <p>The employee may be assigned additional responsibilities as deemed necessary by the Company. By signing this agreement, The Employee acknowledges their understanding of the roles and responsibilities outlined herein and agrees to fulfill them to the best of their abilities.</p>`;
              }
              return `<p><strong>5) Roles & Responsibilities:</strong> During the Employment Tenure, The Employee agrees to diligently perform the duties and responsibilities assigned by the Company. As a member of the team, your role and responsibilities will involve ${escapeCertificateHtml(rolesBlock.text)} The employee may be assigned additional responsibilities as deemed necessary by the Company. By signing this agreement, The Employee acknowledges their understanding of the roles and responsibilities outlined herein and agrees to fulfill them to the best of their abilities.</p>`;
            })()}

            <p><strong>6) Leaves:</strong></p>
            <div style="margin-left: 15px;">
              <p>a) The Employee will be eligible for the following annual leave entitlements, pending prior approval from management.</p>
              <div style="margin-left: 20px; margin-bottom: 10px;">
                i) Earned Leave – 18 days<br>
                ii) Sick Leave – 12 days<br>
                iii) Casual Leave – 6 days
              </div>
              <p>b) Additional leave types, such as Festival Leaves, Maternity / Paternity Leave, Bereavement Leave, and Special Leave, are available as per company policies. All leave requests should be submitted through Hertzsoft ERP Portal with advance notice, and approval is subject to operational requirements.</p>
            </div>

            <p><strong>7) Resignation:</strong> In the event of resignation, the Employee is required to provide a notice period of 15 working days. Any accrued but unused vacation days will be compensated accordingly. The company reserves the right to waive the notice period under certain circumstances.</p>

            <p><strong>8) Retirement:</strong> Upon reaching the age of fifty-eight (58) years, The Employee will automatically retire from employment with the Company on the last day of the month in which this age milestone is attained. However, it is clarified that the Company reserves the right to modify the retirement age at its sole discretion. The Employee may choose to opt for voluntary retirement at any age prior to turning 58 years during their tenure with the establishment if they find themselves unable to satisfactorily continue in service. In such cases, the actual date of retirement shall be the last working day of the calendar month in which The Employee's 58th birthday falls.</p>

            <p><strong>9) Termination:</strong> This Agreement may be terminated by either party upon 15 days written notice to the other party. The Company may also terminate this Agreement immediately upon written notice to the Employee in the event of any of the Material Breach: The Employee commits a material breach of this Agreement, including but not limited to:</p>
          </div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 4: Employment Agreement Clauses 9 bullets - 11 -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <ul class="bullet-list" style="margin-top: 0;">
              <li>Instances of indiscipline, misconduct, or misappropriation.</li>
              <li>Malpractice or unauthorized disclosure of confidential information.</li>
              <li>Contravention of the Social Media Policy or Conflict of Interest Policy.</li>
              <li>Refusal to obey instructions from duly authorized personnel.</li>
              <li>Insolvency or conviction for offenses involving moral turpitude.</li>
              <li>Breach of any terms or conditions outlined in the Agreement, Company policies, or other relevant documents or directives.</li>
              <li>Behavior deemed detrimental to the Company's interests or those of its clients.</li>
              <li>Continued absence from duty for more than eight (8) consecutive working days without proper authorization.</li>
              <li>Prolonged ill health resulting in absence from work for a period exceeding two (2) months without a reasonable expectation of return.</li>
            </ul>

            <p><strong>10) No Alternate Employment / Contract</strong></p>
            <div style="margin-left: 15px;">
              <p>a) Throughout the employment tenure with the company, The Employee is strictly prohibited from engaging in any form of secondary employment or contractual commitments without prior written consent from the company. This prohibition applies to both direct and indirect associations with individuals, businesses, or entities, irrespective of their profit motives, and regardless of whether such engagements occur during or outside of the office hours. Furthermore, explicit written approval from the company must be obtained before undertaking any additional employment, commitments, entrepreneurial ventures, public or private roles, honorary positions, or positions with compensation.</p>
              <p>b) Moreover, The Employee is prohibited from directly or indirectly engaging in any activities that conflict with or undermine the company's best interests, as determined solely at the company's discretion. Additionally, The Employee is required to refrain from disclosing, accessing, or transferring any proprietary or confidential information belonging to their previous employer and/or their clients to the company's systems or premises. The Employee must also uphold any agreements or obligations with their previous employer and/or their clients without any violations.</p>
            </div>

            <p><strong>11) Non-Compete:</strong></p>
            <div style="margin-left: 15px;">
              <p>a) During the Employment Term with the Company, The Employee may have access to sensitive information, including but not limited to key customers, competitor details, and other confidential data ("Confidential Information"). The Employee should acknowledge that the unauthorized disclosure of such Confidential Information could cause irreparable harm to the Company.</p>
              <p>b) Therefore, The Employee agrees that during the employment term and for a period of 12 months thereafter, they will not directly or indirectly engage with or provide any services to any clients, vendors, or competitors of the Company. Additionally, The Employee will refrain from soliciting any team members or resources associated with the Company during this period.</p>
              <p>c) The Employee acknowledges that a breach of this clause could lead to substantial harm to the Company. Therefore, The Employee consents to the Company's entitlement to pursue injunctive relief in a Court of competent jurisdiction in the event of a breach or threatened breach of this clause.</p>
            </div>
          </div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 5: Employment Agreement Clauses 12 - 15 -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <p><strong>12) Education:</strong> During the Employment Term, if The Employee intends to appear for examinations or attend classes, prior written permission must be obtained from the management. The request should include detailed information about the course, including the time frame involved.</p>

            <p><strong>13) Confidentiality:</strong></p>
            <div style="margin-left: 15px;">
              <p>a) The Employee will have access to confidential and proprietary information essential to the company's business operations, encompassing business strategies, financial data, client information, trade secrets, and other proprietary details related to the company.</p>
              <p>b) It is imperative for The Employee to strictly maintain the confidentiality of all such information. The Employee agrees not to disclose, reproduce, or utilize this information for any purpose other than the responsibilities assigned during their employment with the Company. This obligation remains in effect beyond the conclusion of the employment term.</p>
              <p>c) Any violation of this confidentiality obligation may result in the termination of employment and may also lead to legal proceedings. Furthermore, The Employee agrees to promptly return or, if applicable, destroy any company property or documents containing confidential information upon the conclusion of employment.</p>
              <p>d) This confidentiality obligation does not apply to information that is publicly available or becomes public knowledge through no fault of The Employee.</p>
            </div>

            <p><strong>14) Moral Responsibility &amp; Honesty:</strong> The Employee is entrusted with the responsibility to handle the company's finances, materials, and documents with the highest level of honesty and professional ethics. If the Employee is found guilty of gross indiscipline, fraud, misappropriation, or actions contrary to the interests of the Company, their services may be terminated without prior notice.</p>

            <p><strong>15) Secrecy:</strong></p>
            <div style="margin-left: 15px;">
              <p>a) The Employee is prohibited from disclosing, whether verbally, in writing, or via facsimile, any information or details obtained during their employment regarding our operational procedures, technical expertise, security protocols, administrative processes, or organizational affairs, whether pertaining to our operations or those of our clients. This confidentiality obligation applies both during the Employee's tenure with the Company and thereafter.</p>
              <p>b) Additionally, The Employee is required to maintain strict confidentiality regarding the terms and conditions outlined in their service contract, as specified herein or as communicated subsequently. Under no circumstances should The Employee disclose this information to any employee or individual associated with the Company.</p>
            </div>
          </div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 6: Employment Agreement Clauses 16 - 17 & Signatures -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <p><strong>16) Dispute Resolution and Governing law:</strong></p>
            <div style="margin-left: 15px;">
              <p>a) The Parties shall make every effort to resolve any claim, dispute, or controversy ("Dispute") arising from or related to this Agreement, including disputes regarding its existence, validity, interpretation, or breach, through mutual conciliation efforts. This Agreement and the Employee's engagement with the Company shall be governed by and construed in accordance with the laws of India.</p>
              <p>b) Any Dispute shall be exclusively subject to the jurisdiction of the courts in Mumbai. However, notwithstanding the above, the Company reserves the right to seek interim relief, including injunctions, to prevent any breach of this Agreement, in addition to any other available remedies.</p>
            </div>

            <p><strong>17) Background Check:</strong> The Employee's appointment is contingent upon meeting the following conditions:</p>
            <div style="margin-left: 20px;">
              <p>i) <strong>Completion of Background Checks:</strong> This includes verifying the Employee's application materials, education, and employment history.</p>
              <p>ii) Additionally, the Employee's employment is subject to their ability to work for the Company without any restrictions, such as being free from non-compete obligations or other restrictive clauses from previous employment.</p>
            </div>

            <p style="margin-top: 25px;"><strong>IN WITNESS WHEREOF</strong> the parties hereto have hereunto set and subscribed their respective hands to this writing on the day, month and year herein mentioned below.</p>

            <p class="no-justify"><strong>Place: MUMBAI</strong><br>
            <strong>Date: _______________________</strong></p>

            <div style="display: grid; grid-template-columns: minmax(0, 1fr) 190px; gap: 28px; align-items: end; margin-top: 28px; font-size: 13px; line-height: 1.5;">
              <div><strong>FOR THE COMPANY</strong><br>M/s. HERTZSOFT TECHNOLOGIES PVT. LTD.<br><strong>MR. TAHSEEN S. GHATTE</strong><br>CEO, M/s. Hertzsoft Technologies Pvt. Ltd.</div>
              <div style="min-height: 95px; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; text-align: center;">
                ${stampSrc ? `<img src="${stampSrc}" style="max-height: 65px; max-width: 100%; object-fit: contain; margin: 0 auto 5px;" alt="Official Company Seal" />` : ''}
                <div style="width: 100%; border-top: 1px solid #111; padding-top: 4px;"><strong>Authorized Signature &amp; Seal</strong></div>
              </div>
            </div>

            <div style="display: grid; grid-template-columns: minmax(0, 1fr) 190px; gap: 28px; align-items: end; margin-top: 38px; font-size: 13px; line-height: 1.5;">
              <div><strong>EMPLOYEE</strong><br><strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong></div>
              <div style="min-height: 58px; display: flex; flex-direction: column; justify-content: flex-end; text-align: center;">
                <div style="width: 100%; border-top: 1px solid #111; padding-top: 4px;"><strong>Employee Signature</strong></div>
              </div>
            </div>
          </div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 7: Annexure I (Salary Structure) -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div style="text-align: center; margin-bottom: 22px;">
              <div style="font-size: 18px; font-weight: 900; text-decoration: underline; color: #000000;">ANNEXURE – I</div>
              <div style="font-size: 14px; font-weight: 700; color: #1e293b; margin-top: 4px;">(Salary Structure)</div>
            </div>

            <table class="annexure-table">
              <thead>
                <tr>
                  <th style="width: 50px;" class="text-center">Sr</th>
                  <th>Particulars</th>
                  <th style="width: 140px;" class="text-center">Monthly</th>
                  <th style="width: 140px;" class="text-center">Yearly</th>
                </tr>
              </thead>
              <tbody>
                <tr class="bg-gray-sub">
                  <td class="text-center">A</td>
                  <td colspan="3">GROSS SALARY</td>
                </tr>
                <tr>
                  <td class="text-center">1</td>
                  <td>Basic</td>
                  <td class="text-center">${formatInr(salary.monthlyBasic)}</td>
                  <td class="text-center">${formatInr(salary.yearlyBasic)}</td>
                </tr>
                <tr>
                  <td class="text-center">2</td>
                  <td>Dearness Allowance (DA)</td>
                  <td class="text-center">${formatInr(salary.monthlyDa)}</td>
                  <td class="text-center">${formatInr(salary.yearlyDa)}</td>
                </tr>
                <tr>
                  <td class="text-center">3</td>
                  <td>House Rent Allowance (HRA)</td>
                  <td class="text-center">${formatInr(salary.monthlyHra)}</td>
                  <td class="text-center">${formatInr(salary.yearlyHra)}</td>
                </tr>
                <tr>
                  <td class="text-center">4</td>
                  <td>Medical Allowance</td>
                  <td class="text-center">${formatInr(salary.monthlyMed)}</td>
                  <td class="text-center">${formatInr(salary.yearlyMed)}</td>
                </tr>
                <tr style="font-weight: 800; background-color: #f1f5f9;">
                  <td class="text-center">5</td>
                  <td>Total (Gross Salary)</td>
                  <td class="text-center">₹ ${formatInr(salary.monthlyGross)}</td>
                  <td class="text-center">₹ ${formatInr(salary.yearlyGross)}</td>
                </tr>
                <tr style="height: 14px;">
                  <td colspan="4" style="background-color: #ffffff; border-left: none; border-right: none;"></td>
                </tr>
                <tr class="bg-gray-sub">
                  <td class="text-center">B</td>
                  <td colspan="3">DEDUCTIONS</td>
                </tr>
                <tr>
                  <td class="text-center">6</td>
                  <td>Professional Tax</td>
                  <td class="text-center">${formatInr(salary.monthlyPt)}</td>
                  <td class="text-center">${formatInr(salary.yearlyPt)}</td>
                </tr>
                <tr style="height: 14px;">
                  <td colspan="4" style="background-color: #ffffff; border-left: none; border-right: none;"></td>
                </tr>
                <tr style="font-weight: 900; background-color: #e2e8f0; font-size: 13.5px;">
                  <td colspan="2">Total Renumeration Net Salary (A - B)</td>
                  <td class="text-center">₹ ${formatInr(salary.monthlyNet)}</td>
                  <td class="text-center">₹ ${formatInr(salary.yearlyNet)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 8: Annexure II (List of Documents) -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div style="text-align: center; margin-bottom: 22px;">
              <div style="font-size: 18px; font-weight: 900; text-decoration: underline; color: #000000;">ANNEXURE – II</div>
              <div style="font-size: 14px; font-weight: 700; color: #1e293b; margin-top: 4px;">(List of Documents to be Submitted)</div>
            </div>

            <table class="annexure-table">
              <thead>
                <tr>
                  <th style="width: 50px;" class="text-center">Sr</th>
                  <th style="width: 200px;">Category</th>
                  <th>Documents</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="text-center" style="vertical-align: middle;">1</td>
                  <td style="vertical-align: middle; font-weight: 600;">ID Proof &amp;<br>Address Proof</td>
                  <td>
                    <div class="checkbox-item">&#9633; Aadhar Card [Compulsory]</div>
                    <div class="checkbox-item">&#9633; PAN Card [Compulsory]</div>
                    <div class="checkbox-item">&#9633; Voter ID</div>
                    <div class="checkbox-item">&#9633; Driving License</div>
                    <div class="checkbox-item">&#9633; Passport</div>
                  </td>
                </tr>
                <tr>
                  <td class="text-center" style="vertical-align: middle;">2</td>
                  <td style="vertical-align: middle; font-weight: 600;">Educational Details</td>
                  <td>
                    <div class="checkbox-item">&#9633; Graduation Mark sheet of final semester / year</div>
                    <div class="checkbox-item">&#9633; Post Graduation - Mark sheet of final semester/year</div>
                    <div class="checkbox-item">&#9633; Any other Degree/Certificate Mark sheet of final semester / year</div>
                  </td>
                </tr>
                <tr>
                  <td class="text-center" style="vertical-align: middle;">3</td>
                  <td style="vertical-align: middle; font-weight: 600;">Medical Fitness</td>
                  <td>
                    <div class="checkbox-item">&#9633; Medical Certificate obtained from a registered Medical Practitioner</div>
                  </td>
                </tr>
              </tbody>
            </table>

            <div style="margin-top: 14px;">
              <p><strong>Note:</strong></p>
              <ol style="margin: 0 0 10px 20px; padding: 0;">
                <li style="margin-bottom: 5px;">All documents should be submitted not later than 10 days from the date of joining, failing which will be considered as non-compliance.</li>
                <li>All documents should be self-attested Photocopy. Medical Certificate should be submitted Original.</li>
              </ol>

              <p style="margin-top: 12px;">I <strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong> acknowledge and agree to submit all required documents within 10 days of my joining date. Furthermore, I affirm that all submitted documents will be accurate and truthful.</p>

              <div class="acceptance-sign-grid annexure-acceptance-sign-grid">
                <div class="candidate-sign-col">
                  <div class="candidate-sign-space"></div>
                  <div class="candidate-sign-name">${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</div>
                  <div class="candidate-sign-label">Signature</div>
                </div>
                <div class="meta-sign-col">
                  <div class="sign-meta-row"><strong>Place:</strong> Mumbai</div>
                  <div class="sign-meta-row"><strong>Date:</strong> <span class="sign-underline"></span></div>
                </div>
              </div>
            </div>
          </div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 9: Annexure III (Acknowledgement and Acceptance) -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div style="text-align: center; margin-bottom: 24px;">
              <div style="font-size: 18px; font-weight: 900; text-decoration: underline; color: #000000;">ANNEXURE – III</div>
              <div style="font-size: 14px; font-weight: 700; color: #1e293b; margin-top: 4px;">(Acknowledgement and Acceptance of Appointment)</div>
            </div>

            <p style="margin-bottom: 16px;">a. Any change in the joining date must be sent to HR at least 7 days prior to your original joining date.</p>

            <p style="margin-bottom: 18px;">b. I <strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong> have read and understood thoroughly the rules of service and the above terms of my appointment of my service and I do hereby agree with all terms as above and I shall abide by all general rules of service which are now or may thereafter to be in force &amp; accordingly I accept my appointment of my service with you and shall be joining Hertzsoft Technologies Pvt. Ltd. on <strong>${joiningDateStr}</strong>.</p>

            <p style="margin-top: 18px; font-weight: 600;">This offer letter is valid subject to the verification of details provided by the candidate.</p>

            <div class="acceptance-sign-grid annexure-acceptance-sign-grid" style="margin-top: 24px;">
              <div class="candidate-sign-col">
                <div class="candidate-sign-space"></div>
                <div class="candidate-sign-name">${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</div>
                <div class="candidate-sign-label">Signature</div>
              </div>
              <div class="meta-sign-col">
                <div class="sign-meta-row"><strong>Place:</strong> Mumbai</div>
                <div class="sign-meta-row"><strong>Date:</strong> <span class="sign-underline"></span></div>
              </div>
            </div>
          </div>
          ${footerOfficeAddressHtml}
        </div>

      </body>
      </html>
    `;
  }

  // 2. Appraisal Letter Template (Official Letterhead - 2 Pages Pixel-Identical)
  if (cert.document_type === 'Appraisal Letter') {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <title>Appraisal Letter - ${cert.candidate_name} - Hertzsoft Technologies</title>
        <style>
          ${sharedDocumentStyles}
        </style>
      </head>
      <body>

        <!-- PAGE 1: Appraisal Salary Revision & Annexure I -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div class="meta-row">
              <div>Ref No.: ${cert.certificate_number}</div>
              <div>Dated: ${issueDateStr}</div>
            </div>

            <div class="candidate-address-box">
              <strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong><br>
              ${addressHtml}
            </div>

            <div class="subject-heading">
              Sub: Appraisal Salary Revision as ${cert.course_or_domain}
            </div>

            <p><strong>${genderHonorific} ${cleanCandidateName},</strong></p>

            <p class="p-indent">Congratulations! We are pleased to inform you that, following a review of your performance and contribution to Hertzsoft, the Company has approved the revision to your compensation as appraisal along with your designation being promoted as <strong>${cert.course_or_domain}</strong> at Hertzsoft Technologies Pvt. Ltd.</p>

            <p class="p-indent">Your revised salary will be effective from <strong>${joiningDateStr}</strong>. The revised compensation details are provided below:</p>

            <div style="text-align: center; margin: 14px 0 10px 0;">
              <div style="font-size: 16px; font-weight: 800; text-decoration: underline; color: #000000;">ANNEXURE – I</div>
              <div style="font-size: 13.5px; font-weight: 600; color: #000000; margin-top: 2px;">(Salary Structure)</div>
            </div>

            <table class="annexure-table" style="margin: 8px 0;">
              <thead>
                <tr>
                  <th style="width: 45px;" class="text-center">Sr</th>
                  <th>Particulars</th>
                  <th style="width: 140px;" class="text-center">Monthly</th>
                  <th style="width: 140px;" class="text-center">Yearly</th>
                </tr>
              </thead>
              <tbody>
                <tr class="bg-gray-sub">
                  <td class="text-center">A</td>
                  <td colspan="3">GROSS SALARY</td>
                </tr>
                <tr>
                  <td class="text-center">1</td>
                  <td>Basic</td>
                  <td class="text-center">${formatInr(salary.monthlyBasic)}</td>
                  <td class="text-center">${formatInr(salary.yearlyBasic)}</td>
                </tr>
                <tr>
                  <td class="text-center">2</td>
                  <td>Dearness Allowance (DA)</td>
                  <td class="text-center">${formatInr(salary.monthlyDa)}</td>
                  <td class="text-center">${formatInr(salary.yearlyDa)}</td>
                </tr>
                <tr>
                  <td class="text-center">3</td>
                  <td>House Rent Allowance (HRA)</td>
                  <td class="text-center">${formatInr(salary.monthlyHra)}</td>
                  <td class="text-center">${formatInr(salary.yearlyHra)}</td>
                </tr>
                <tr>
                  <td class="text-center">4</td>
                  <td>Medical Allowance</td>
                  <td class="text-center">${formatInr(salary.monthlyMed)}</td>
                  <td class="text-center">${formatInr(salary.yearlyMed)}</td>
                </tr>
                <tr style="font-weight: 800; background-color: #f1f5f9;">
                  <td class="text-center">5</td>
                  <td>Total (Gross Salary)</td>
                  <td class="text-center">₹ ${formatInr(salary.monthlyGross)}</td>
                  <td class="text-center">₹ ${formatInr(salary.yearlyGross)}</td>
                </tr>
                <tr style="height: 12px;">
                  <td colspan="4" style="background-color: #ffffff; border-left: none; border-right: none;"></td>
                </tr>
                <tr class="bg-gray-sub">
                  <td class="text-center">B</td>
                  <td colspan="3">DEDUCTIONS</td>
                </tr>
                <tr>
                  <td class="text-center">6</td>
                  <td>Professional Tax</td>
                  <td class="text-center">${formatInr(salary.monthlyPt)}</td>
                  <td class="text-center">${formatInr(salary.yearlyPt)}</td>
                </tr>
                <tr style="height: 12px;">
                  <td colspan="4" style="background-color: #ffffff; border-left: none; border-right: none;"></td>
                </tr>
                <tr style="font-weight: 900; background-color: #e2e8f0; font-size: 13.5px;">
                  <td colspan="2">Total Renumeration Net Salary (A - B)</td>
                  <td class="text-center">₹ ${formatInr(salary.monthlyNet)}</td>
                  <td class="text-center">₹ ${formatInr(salary.yearlyNet)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 2: Agreement Witness & Deliverables -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content" style="padding-top: 55mm;">
            <p style="margin-bottom: 25px; line-height: 1.45;"><strong>IN WITNESS WHEREOF</strong> the parties hereto have hereunto set and subscribed their respective hands to this writing on the day, month and year herein mentioned below.</p>

            <div style="margin-bottom: 30px; font-size: 13.5px; line-height: 1.6;">
              <strong>Place: MUMBAI</strong><br>
              <strong>Date: _______________________</strong>
            </div>

            <div style="display: grid; grid-template-columns: minmax(0, 1fr) 190px; gap: 28px; align-items: end; margin-bottom: 34px; font-size: 13px; line-height: 1.5;">
              <div><strong>FOR THE COMPANY</strong><br>M/s. HERTZSOFT TECHNOLOGIES PVT. LTD.<br><strong>MR. TAHSEEN S. GHATTE</strong><br>CEO, M/s. Hertzsoft Technologies Pvt. Ltd.</div>
              <div style="min-height: 95px; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; text-align: center;">
                ${stampSrc ? `<img src="${stampSrc}" style="max-height: 65px; max-width: 100%; object-fit: contain; margin: 0 auto 5px;" alt="Official Company Seal" />` : ''}
                <div style="width: 100%; border-top: 1px solid #111; padding-top: 4px;"><strong>Authorized Signature &amp; Seal</strong></div>
              </div>
            </div>

            <div style="display: grid; grid-template-columns: minmax(0, 1fr) 190px; gap: 28px; align-items: end; font-size: 13px; line-height: 1.5;">
              <div><strong>EMPLOYEE</strong><br><strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong></div>
              <div style="min-height: 58px; display: flex; flex-direction: column; justify-content: flex-end; text-align: center;">
                <div style="width: 100%; border-top: 1px solid #111; padding-top: 4px;"><strong>Employee Signature</strong></div>
              </div>
            </div>

          </div>
          ${footerOfficeAddressHtml}
        </div>

      </body>
      </html>
    `;
  }

  // 3. Experience & Relieving Letter Template (Official Letterhead - 2 Pages Pixel-Identical)
  if (cert.document_type === 'Experience Letter') {
    const relievingRefNo = cert.certificate_number.replace('EXPERIENCE', 'RELIEVING').replace('/EXP/', '/RELIEVING/');
    const resignationDateStr = cert.resignation_date 
      ? formatLongDate(cert.resignation_date) 
      : formatLongDate(new Date(new Date(cert.end_date || cert.issue_date).getTime() - 33 * 24 * 3600 * 1000));
    const relievingDateStr = formatLongDate(cert.end_date || cert.issue_date);

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <title>Experience &amp; Relieving Letter - ${cert.candidate_name} - Hertzsoft Technologies</title>
        <style>
          ${sharedDocumentStyles}
        </style>
      </head>
      <body>

        <!-- PAGE 1: Relieving Letter -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div class="meta-row">
              <div>Ref No.: ${relievingRefNo}</div>
              <div>Dated: ${issueDateStr}</div>
            </div>

            <div class="candidate-address-box">
              <strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong><br>
              ${addressHtml}
            </div>

            <div class="subject-heading">
              Sub: Relieve from the post of ${cert.course_or_domain} at Hertzsoft Technologies Pvt. Ltd.
            </div>

            <p><strong>${genderHonorific} ${cleanCandidateName},</strong></p>

            <p class="p-indent">We have received your resignation letter dated <strong>${resignationDateStr}</strong>, in which you requested to be relieved from your position with our company.</p>

            <p class="p-indent">We are writing to inform you that your resignation has been accepted, and your duties have been concluded as of <strong>${relievingDateStr}</strong>, at the close of business hours. This action is subject to the terms and conditions outlined in your appointment letter and the <strong>Employment Agreement</strong> that you signed.</p>

            <p class="p-indent">As stipulated in the Employment Agreement, we trust that you will uphold the confidentiality of the company’s trade secrets, proprietary information, and any other knowledge acquired during your employment. You are prohibited from engaging, either directly or indirectly, with any customer, client, or vendor with whom you had dealings during your tenure, or with any organization associated with such entities, for a period of 12 months following the cessation of your employment.</p>

            <p class="p-indent">Furthermore, you acknowledge and agree that, except for your full and final settlement of compensation, which will be completed within 45 working days from the issuance of your clearance certificate, you have no outstanding claims or rights against the company, its officers, or employees.</p>

            <p class="p-indent">You also confirm and agree that you will refrain from making or publishing any derogatory or disparaging statements or engaging in any activities intended to or likely to damage the reputation of the company or its affiliates, officers, or employees.</p>

            <p class="p-indent">We extend our best wishes to you for your future endeavors.</p>

            <div style="margin-top: 15px; margin-left: auto; width: 220px; text-align: center;">
              ${stampSrc ? `<img src="${stampSrc}" style="height: 62px; display: block; margin: 0 auto 2px auto;" alt="Official Stamp & Signature" />` : ''}
              <div style="border-top: 1.8px solid #000000; width: 100%; margin: 2px 0 4px 0;"></div>
              <strong style="font-size: 13.5px; letter-spacing: 0.5px; color: #000000;">TAHSEEN GHATTE</strong><br>
              <span style="font-size: 12.5px; color: #000000;">Chief Executive Officer</span>
            </div>
          </div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 2: Experience Certificate (TO WHOMSOEVER IT MAY CONCERN) -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div class="meta-row">
              <div>Ref No.: ${cert.certificate_number}</div>
              <div>Dated: ${issueDateStr}</div>
            </div>

            <div style="text-align: center; margin: 24px 0 26px 0;">
              <span style="font-size: 17px; font-weight: 800; text-decoration: underline; letter-spacing: 0.5px; color: #000000;">TO WHOMSOEVER IT MAY CONCERN</span>
            </div>

            <p class="p-indent">This is to certify that <strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong> worked for the position of <strong>${cert.course_or_domain}</strong> starting from <strong>${joiningDateStr}</strong> to <strong>${relievingDateStr}</strong> at Hertzsoft Technologies Pvt. Ltd.</p>

            ${(() => {
              const expRoles = formatCertificateRolesBlock(cert.roles_responsibilities, { ignoreText: defaultRoles });
              if (!expRoles.isEmpty && expRoles.useBullets && expRoles.items.length > 0) {
                return `<p class="p-indent">During ${pronounPossessive} tenure with the Company, ${pronounSubjectLower} carried out the assigned responsibilities efficiently, including:</p>
            <ul class="bullet-list" style="margin-top: 2px;">
              ${expRoles.items.map((item) => `<li>${escapeCertificateHtml(item)}</li>`).join('\n              ')}
            </ul>
            <p class="p-indent">${pronounSubject} is sincere and hard-working person with a very professional approach.</p>`;
              }
              if (!expRoles.isEmpty) {
                return `<p class="p-indent">During ${pronounPossessive} tenure with the Company, ${pronounSubjectLower} handled key responsibilities involving ${escapeCertificateHtml(expRoles.text)} in accordance with the Company's requirements. ${pronounSubject} is sincere and hard-working person with a very professional approach.</p>`;
              }
              return `<p class="p-indent">During ${pronounPossessive} tenure with the Company, ${pronounSubjectLower} carried out the responsibilities assigned to ${pronounObject} in accordance with the Company's requirements. ${pronounSubject} is sincere and hard-working person with a very professional approach.</p>`;
            })()}

            <p class="p-indent">To be the best of our knowledge ${pronounSubjectLower} bears a good moral character, team player and we found ${pronounObject} to be diligent and capable to handle the allocated task efficient with best of ${pronounPossessive} knowledge and abilities.</p>

            <p class="p-indent">This is to inform that <strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong> has been relieved of all ${pronounPossessive} duties. We thank ${pronounObject} for ${pronounPossessive} contributions to the Company and We wish ${pronounObject} good luck and great future professional endeavors.</p>

            <div style="margin-top: 35px; margin-left: auto; width: 220px; text-align: center;">
              ${stampSrc ? `<img src="${stampSrc}" style="height: 62px; display: block; margin: 0 auto 2px auto;" alt="Official Stamp & Signature" />` : ''}
              <div style="border-top: 1.8px solid #000000; width: 100%; margin: 2px 0 4px 0;"></div>
              <strong style="font-size: 13.5px; letter-spacing: 0.5px; color: #000000;">TAHSEEN GHATTE</strong><br>
              <span style="font-size: 12.5px; color: #000000;">Chief Executive Officer</span>
            </div>
          </div>
          ${footerOfficeAddressHtml}
        </div>

      </body>
      </html>
    `;
  }

  // 4. Employment Letter Template (Confirmation of Employment - 1 Page Pixel-Identical)
  if (cert.document_type === 'Employment Letter') {
    const defaultEmploymentRoles = 'performing assigned responsibilities across company and client projects with professionalism and dedication.';
    const empRolesBlock = formatCertificateRolesBlock(cert.roles_responsibilities, {
      fallbackText: defaultEmploymentRoles,
      ignoreText: defaultRoles
    });

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <title>Employment Letter - ${cert.candidate_name} - Hertzsoft Technologies</title>
        <style>
          ${sharedDocumentStyles}
        </style>
      </head>
      <body>

        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div class="meta-row">
              <div>Ref No.: ${cert.certificate_number}</div>
              <div></div>
            </div>

            <div style="text-align: center; margin: 22px 0 16px 0;">
              <span style="font-size: 17px; font-weight: 800; text-decoration: underline; letter-spacing: 0.5px; color: #000000;">TO WHOMSOEVER IT MAY CONCERN</span>
            </div>

            <div style="text-align: center; font-size: 13.5px; font-weight: 700; margin-bottom: 24px; color: #000000;">
              Sub: Confirmation of employment as ${cert.course_or_domain} for ${genderHonorific} ${cleanCandidateName}
            </div>

            <p class="p-indent">This is to certify that <strong>${genderHonorific} ${cleanCandidateName}</strong> has been employed with <strong>Hertzsoft Technologies Pvt. Ltd.</strong> as a <strong>${cert.course_or_domain}</strong> since <strong>${joiningDateStr}</strong>.</p>

            ${empRolesBlock.useBullets && empRolesBlock.items.length > 0
              ? `<p class="p-indent">${pronounSubject} is responsible for:</p>
            <ul class="bullet-list" style="margin-top: 2px;">
              ${empRolesBlock.items.map((item) => `<li>${escapeCertificateHtml(item)}</li>`).join('\n              ')}
            </ul>`
              : `<p class="p-indent">${pronounSubject} is responsible for ${escapeCertificateHtml(empRolesBlock.text)}</p>`}

            <p class="p-indent">During ${pronounPossessive} tenure with us, ${pronounSubjectLower} has consistently demonstrated professionalism, dedication, and strong subject knowledge. ${pronounSubject} is a reliable team member and makes a valuable contribution to the growth and success of our organization.</p>

            <div style="margin-top: 25px; font-size: 13.5px; line-height: 1.6; color: #000000;">
              <strong>Date:</strong> ${issueDateStr}<br>
              <strong>Place:</strong> Mumbai
            </div>

            <div style="margin-top: 15px; font-size: 13px; line-height: 1.4; color: #000000;">
              ${stampSrc ? `<img src="${stampSrc}" style="height: 68px; display: block; margin-bottom: 4px;" alt="Official Stamp & Signature" />` : ''}
              <strong style="font-size: 13.5px; letter-spacing: 0.5px;">TAHSEEN S. GHATTE</strong><br>
              Chief Executive Officer<br>
              Hertzsoft Technologies Private Limited
            </div>
          </div>
          ${footerOfficeAddressHtml}
        </div>

      </body>
      </html>
    `;
  }

  // 5. Internship Offer Letter (8 Pages - 1:1 Pixel Identical with Authentic Letterhead)
  if (cert.document_type === 'Internship Offer Letter') {
    const greetingName = escapeCertificateHtml(getRecipientGreetingName(cleanCandidateName));
    const internDurationMonths = cert.probation_months || (cert.start_date && cert.end_date ? Math.max(1, Math.round((new Date(cert.end_date) - new Date(cert.start_date)) / (30.44 * 24 * 3600 * 1000))) : 5);
    const internDurationWords = internDurationMonths === 1 ? 'ONE MONTH' : internDurationMonths === 2 ? 'TWO MONTHS' : internDurationMonths === 3 ? 'THREE MONTHS' : internDurationMonths === 4 ? 'FOUR MONTHS' : internDurationMonths === 5 ? 'FIVE MONTHS' : internDurationMonths === 6 ? 'SIX MONTHS' : `${internDurationMonths} MONTHS`;
    const internEndDateStr = cert.end_date ? formatLongDate(cert.end_date) : formatLongDate(new Date(new Date(cert.start_date || cert.issue_date).getTime() + (internDurationMonths * 30.5 * 24 * 3600 * 1000)));
    const customInternBullets = parseCertificateRoleLines(cert.roles_responsibilities, defaultRoles);
    const internRolesHtml =
      customInternBullets.length > 0
        ? customInternBullets.map((item) => `<li>${escapeCertificateHtml(item)}</li>`).join('\n              ')
        : `<li>Contributing to relevant tasks or projects integral to the internship.</li>
              <li>Conducting research and analytical tasks as directed by the Company.</li>
              <li>Actively engaging in team meetings and offering valuable input during discussions.</li>
              <li>Providing regular updates on project progress to the Team Leader/Project Manager.</li>
              <li>Demonstrating the status of assigned projects through weekly presentations or as requested by relevant authorities.</li>
              <li>Participating in policy formulation and system planning initiatives at state, regional, and national levels to advance the company's development.</li>
              <li>Engaging in client counseling, interactions, and maintaining positive public relations.</li>
              <li>Assisting in administrative planning and development across various projects.</li>
              <li>Maintaining accurate records and documentation pertaining to assigned responsibilities.</li>
              <li>Adhering strictly to Company policies and procedures.</li>
              <li>Seeking guidance and clarification from supervisors whenever necessary.</li>
              <li>Ensuring the confidentiality of sensitive Company information is always upheld.</li>
              <li>Participating in training sessions and examinations as required for skill enhancement and professional development.</li>`;

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <title>Internship Offer Letter - ${cert.candidate_name} - Hertzsoft Technologies</title>
        <style>
          ${sharedDocumentStyles}
        </style>
      </head>
      <body>

        <!-- PAGE 1: Offer cum Appointment of Internship -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div class="meta-row">
              <div>Ref No.: ${cert.certificate_number}</div>
              <div>Dated: ${issueDateStr}</div>
            </div>

            <div class="candidate-address-box">
              <strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong><br>
              ${addressHtml}
            </div>

            <div class="subject-heading">
              Sub: Offer cum Appointment of Internship as ${cert.course_or_domain}
            </div>

            <p><strong>Dear ${greetingName},</strong></p>

            <p class="p-indent">Congratulations! Following your application and the subsequent selection process, we are thrilled to extend an offer for the Internship as <strong>${cert.course_or_domain}</strong> at Hertzsoft Technologies Pvt. Ltd.</p>

            <p class="p-indent">Your designation will be <strong>Junior ${cert.course_or_domain}</strong>, and your Personal Level will be 1. The location for your reporting will be ${cert.reporting_location || 'Dongri, Mumbai, India'}, and your expected joining date is <strong>${joiningDateStr}</strong>.</p>

            <p class="p-indent">While this internship is primarily focused on skill development and hands-on experience, please be aware that the compensation is limited due to the nature of the internship. We understand the dedication and passion you bring to the role, and we're excited about the opportunity to work together.</p>

            <p class="p-indent">Your appointment will be governed by the terms and conditions of Internship presented in <strong>Internship Agreement</strong>, as well as any rules, regulations, and practices currently in place at the time of internship.</p>

            <p><strong>Please note:</strong></p>
            <ul class="bullet-list">
              <li>This offer is contingent upon satisfactory professional reference checks.</li>
              <li>This offer is valid for 15 Days from the date of offer. Any extension shall be at the discretion of Hertzsoft and shall be communicated to you in writing.</li>
              <li>Before commencing internship with Hertzsoft, you must provide evidence of your right to work in India and any other documentation requested by Hertzsoft.</li>
            </ul>

            <div style="margin-top: 6px;">
              Sincerely,<br>
              ${stampSrc ? `<img src="${stampSrc}" class="ceo-stamp-img" alt="Official Stamp & Signature" />` : '<div style="height: 50px;"></div>'}
              <strong>TAHSEEN S. GHATTE</strong><br>
              Chief Executive Officer
            </div>

            <div class="acceptance-section">
              <p class="acceptance-note">I have read, understood and accept the above-mentioned terms.</p>
              <div class="acceptance-sign-grid">
                <div class="candidate-sign-col">
                  <div class="candidate-sign-space"></div>
                  <div class="candidate-sign-name">${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</div>
                  <div class="candidate-sign-label">Signature</div>
                </div>
                <div class="meta-sign-col">
                  <div class="sign-meta-row"><strong>Place:</strong> Mumbai</div>
                  <div class="sign-meta-row"><strong>Date:</strong> <span class="sign-underline"></span></div>
                </div>
              </div>
            </div>
          </div>
          <div class="page-number-footer">- 1 -</div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 2: Internship Agreement Preamble & Clauses 1-4 -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div class="clause-heading">INTERNSHIP AGREEMENT</div>

            <p class="p-indent">This Internship Agreement ("Agreement") is hereby made, executed and entered into as of ${issueDateStr}, by and between <strong>M/S. HERTZSOFT TECHNOLOGIES PRIVATE LIMITED</strong>, a company incorporated under the Companies Act, 2013, with its current working office located at Office No. 105, 1st Floor, A-Wing, Al-Ameer Tower, Jail Road (S), Dongri, Mumbai: 400 009 (hereinafter referred to as "The Company"), and <strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong>, residing at ${singleLineAddress} (hereinafter referred to as "The Intern").</p>

            <p class="p-indent">WHEREAS, the Company desires to offer an internship to the Intern, and the Intern desires to accept such internship upon the terms and conditions set forth herein.</p>

            <p class="p-indent">NOW, THEREFORE, in consideration of the mutual covenants contained herein, the parties agree as follows:</p>

            <p><strong>1) Internship</strong></p>
            <p>The Company agrees to provide the internship program as <strong>${cert.course_or_domain}</strong> (the "Internship") for a period of <strong>${internDurationWords}</strong>, commencing on <strong>${joiningDateStr}</strong>, and ending on <strong>${internEndDateStr}</strong> (the "Internship Term").</p>

            <p><strong>2) Stipends:</strong></p>
            <p>${cert.stipend ? `The Company agrees to provide a monthly stipend of INR ${formatInr(cert.stipend)}/- per month to the Intern during the active Internship Term.` : 'The Internship is an unpaid learning experience focused on skill development and gaining hands-on experience. The Company is committed to providing the Intern with valuable opportunities to learn and grow in their chosen field.'}</p>

            <p><strong>3) Work Location:</strong></p>
            <p>The Intern will be primarily working from the office located at Office No. 105, 1st Floor, A-Wing, Al-Ameer Tower, Jail Road (S), Dongri, Mumbai: 400 009. The company also retains the authority to request the Intern to work remotely occasionally, in alignment with business requirements or governmental directives.</p>

            <p><strong>4) Office Timings:</strong></p>
            <p>During the Internship Term, the Intern is expected to adhere to the standard working hours, typically eight (8) hours per day, excluding breaks, within the limits set by relevant laws. The company may require the Intern to work additional hours or days, including weekends, based on project needs, business requirements, or for the satisfactory completion of the internship duties, within legal limits. Any changes to the internship\'s working hours will be prior communicated to the Intern.</p>
            <p>The Intern’s work hours will be monitored by the company through established systems and processes, which are expected to always be adhered by the Intern.</p>
          </div>
          <div class="page-number-footer">- 2 -</div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 3: Internship Agreement Clauses 5-7 -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <p><strong>5) Roles &amp; Responsibilities:</strong></p>
            <p>During the Internship Tenure, The Intern agrees to diligently perform the duties and responsibilities assigned by the Company. These responsibilities may include, but are not limited to:</p>
            <ul class="bullet-list" style="margin-top: 2px;">
              ${internRolesHtml}
            </ul>

            <p>This list is illustrative and not exhaustive. The Intern may be assigned additional responsibilities as deemed necessary by the Company.</p>
            <p>By signing this agreement, The Intern acknowledges their understanding of the roles and responsibilities outlined herein and agrees to fulfill them to the best of their abilities.</p>

            <p><strong>6) Leaves:</strong></p>
            <p>The Intern will be entitled to receive 2 days of paid Monthly Leaves / Casual Leaves / Paid Sick Leave for personal illness or medical appointments and leave on official public holidays observed by the Company.</p>
            <p>Additional leave types, such as maternity / paternity leave, bereavement leave, and special leave, are available as per company policies. All leave requests should be submitted through Hertzsoft ERP Portal with advance notice, and approval is subject to operational requirements.</p>

            <p><strong>7) Resignation:</strong></p>
            <p>In the event of resignation, the Intern is required to provide a notice period of 15 working days. Any accrued but unused vacation days will be compensated accordingly. The company reserves the right to waive the notice period under certain circumstances.</p>
          </div>
          <div class="page-number-footer">- 3 -</div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 4: Internship Agreement Clauses 8-10 -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <p><strong>8) Termination:</strong></p>
            <p>This Agreement may be terminated by either party upon 15 days\' written notice to the other party. The Company may also terminate this Agreement immediately upon written notice to the Intern in the event of any of the Material Breach: The Intern commits a material breach of this Agreement, including but not limited to:</p>
            <ul class="bullet-list" style="margin-top: 2px;">
              <li>Instances of indiscipline, misconduct, or misappropriation.</li>
              <li>Malpractice or unauthorized disclosure of confidential information.</li>
              <li>Contravention of the Social Media Policy or Conflict of Interest Policy.</li>
              <li>Acts undermining integrity, including embezzlement, misappropriation, misuse, or damage to Company assets, property, or reputation.</li>
              <li>Refusal to obey instructions from duly authorized personnel.</li>
              <li>Insolvency or conviction for offenses involving moral turpitude.</li>
              <li>Breach of any terms or conditions outlined in the Agreement, Company policies, or other relevant documents or directives.</li>
              <li>Behavior deemed detrimental to the Company\'s interests or those of its clients.</li>
              <li>Continued absence from duty for more than eight (8) consecutive working days without proper authorization.</li>
              <li>Prolonged ill health resulting in absence from work for a period exceeding two (2) months without a reasonable expectation of return.</li>
            </ul>

            <p><strong>9) No Alternate Employment / Contract</strong></p>
            <p>During the internship period with the company, engagement in any form of secondary employment or internship or contractual commitments is strictly prohibited without prior written consent from the company. This prohibition extends to both direct and indirect associations with individuals, businesses, or entities, regardless of their profit motives, and irrespective of whether such engagements occur during or outside of the internship hours. Moreover, explicit written approval from the company must be obtained before undertaking any additional employment, commitments, entrepreneurial ventures, public or private roles, honorary positions, or positions with compensation.</p>
            <p>Additionally, engaging, either directly or indirectly, in any activities that conflict with or undermine the company\'s best interests, as determined solely at the company\'s discretion, is prohibited. Furthermore, abstention from disclosing, accessing, or transferring any proprietary or confidential information belonging to the previous employer and/or their clients to the company\'s systems or premises is required. Upholding any agreements or obligations with the previous employer and/or their clients, without any violations, is also mandated.</p>

            <p><strong>10) Non-Compete:</strong></p>
            <p>During the Internship Term with the Company, the Intern will have access to sensitive information, including but not limited to key customers, competitor details, and other confidential data ("Confidential Information"). The Intern should acknowledge that the unauthorized disclosure of such Confidential Information could cause irreparable harm to the Company.</p>
          </div>
          <div class="page-number-footer">- 4 -</div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 5: Internship Agreement Clauses 11-14 -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <p>Therefore, the Intern agrees that during internship term and for a period of 12 months thereafter, will not directly or indirectly engage with or provide any services to any clients, vendors, or competitors of the Company. Additionally, the Intern will refrain from soliciting any team members or resources associated with the Company during this period.</p>
            <p>The Intern acknowledges that a breach of this clause could lead to substantial harm to the Company. Therefore, The Intern consents to the Company\'s entitlement to pursue injunctive relief in a Court of competent jurisdiction in the event of a breach or threatened breach of this clause.</p>

            <p><strong>11) Education:</strong></p>
            <p>During the Internship Tenure, if The Intern intends to appear for some examinations or attend classes, prior written permission must be obtained from the management. The request should include detailed information about the course, including the time frame involved.</p>

            <p><strong>12) Confidentiality:</strong></p>
            <p>As a participant in the internship program with the Company, the Intern will gain access to confidential and proprietary information integral to the company\'s business operations. This may encompass, but is not limited to, business strategies, financial data, client information, trade secrets, and any other proprietary details related to the company.</p>
            <p>During the internship, the Intern is required to uphold the strict confidentiality of all such information. The Intern agrees not to disclose, reproduce, or utilize this information for any purpose other than the responsibilities assigned during the internship with the Company. This obligation remains in effect beyond the conclusion of the internship.</p>
            <p>Any breach of this confidentiality obligation may result in the termination of the internship and may also lead to legal proceedings. Moreover, the Intern agrees to promptly return or, if applicable, destroy any company property or documents containing confidential information upon the conclusion of the internship.</p>
            <p>This confidentiality obligation does not apply to information that is publicly available or becomes public knowledge through no fault of the Intern.</p>

            <p><strong>13) Moral Responsibility &amp; Honesty:</strong></p>
            <p>The Intern is entrusted with the responsibility to handle the company\'s finances, materials, and documents with the highest level of honesty and professional ethics. If the Intern is found guilty of gross indiscipline, fraud, misappropriation, or actions contrary to the interests of the Company, their services may be terminated without prior notice.</p>

            <p><strong>14) Dispute Resolution and Governing law:</strong></p>
            <p>The Parties shall endeavor to amicably resolve any claim, dispute, or controversy ("Dispute") arising from or relating to this Agreement, including disputes regarding its existence, validity, interpretation, or breach, through mutual</p>
          </div>
          <div class="page-number-footer">- 5 -</div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 6: Internship Agreement Clause 15 & Signatures -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <p>conciliation efforts. This Agreement and the Intern\'s engagement with the Company shall be governed by and construed in accordance with the laws of India. Any Dispute shall be exclusively subject to the jurisdiction of the courts in Mumbai. However, notwithstanding the above, the Company reserves the right to seek interim relief, including injunctions, to prevent any breach of this Agreement, in addition to any other available remedies.</p>

            <p><strong>15) Background Check &amp; Medical Fitness Certificate:</strong></p>
            <p>The Intern\'s appointment is subject to the fulfillment of the following conditions:</p>
            <div style="margin-left: 15px; margin-bottom: 8px;">
              <p>i) <strong>Acquisition of a Medical Fitness Certificate:</strong> The medical certificate must be issued by a qualified medical practitioner holding at least an M.B.B.S. Degree and registered with the Medical Council of India. The certificate\'s issuance date should not exceed one year from the date of application. Please refer to the attached email for the certificate format.</p>
              <p>ii) <strong>Completion of Background Checks:</strong> This includes verifying the Intern\'s application materials, education, and employment history.</p>
              <p>iii) Additionally, the Intern\'s employment is contingent upon their ability to work for the Company without any restrictions, such as being free from non-compete obligations or other restrictive clauses from previous employment.</p>
            </div>

            <p style="margin-top: 10px;"><strong>IN WITNESS WHEREOF</strong> the parties hereto have hereunto set and subscribed their respective hands to this writing on the day, month and year herein mentioned below.</p>

            <div class="no-justify" style="margin-bottom: 12px; font-size: 13px; line-height: 1.5;">
              <strong>Place: MUMBAI</strong><br>
              <strong>Date: _______________________</strong>
            </div>

            <div style="display: grid; grid-template-columns: minmax(0, 1fr) 190px; gap: 28px; align-items: end; margin-bottom: 18px; font-size: 12.8px; line-height: 1.45;">
              <div><strong>FOR THE COMPANY</strong><br>M/s. HERTZSOFT TECHNOLOGIES PVT. LTD.<br><strong>MR. TAHSEEN S. GHATTE</strong><br>CEO, M/s. Hertzsoft Technologies Pvt. Ltd.</div>
              <div style="min-height: 80px; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; text-align: center;">
                ${stampSrc ? `<img src="${stampSrc}" style="max-height: 58px; max-width: 100%; object-fit: contain; margin: 0 auto 4px;" alt="Official Company Seal" />` : ''}
                <div style="width: 100%; border-top: 1px solid #111; padding-top: 4px;"><strong>Authorized Signature &amp; Seal</strong></div>
              </div>
            </div>

            <div style="display: grid; grid-template-columns: minmax(0, 1fr) 190px; gap: 28px; align-items: end; font-size: 12.8px; line-height: 1.45;">
              <div><strong>INTERN</strong><br><strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong><br>Witness: ______________________________</div>
              <div style="min-height: 46px; display: flex; flex-direction: column; justify-content: flex-end; text-align: center;">
                <div style="width: 100%; border-top: 1px solid #111; padding-top: 4px;"><strong>Intern Signature</strong></div>
              </div>
            </div>

          </div>
          <div class="page-number-footer">- 6 -</div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 7: Annexure I (List of Documents to be Submitted) -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div style="text-align: center; margin-bottom: 18px;">
              <div style="font-size: 18px; font-weight: 900; text-decoration: underline; color: #000000;">ANNEXURE – I</div>
              <div style="font-size: 14px; font-weight: 700; color: #1e293b; margin-top: 4px;">(List of Documents to be Submitted)</div>
            </div>

            <table class="annexure-table">
              <thead>
                <tr>
                  <th style="width: 50px;" class="text-center">Sr</th>
                  <th style="width: 200px;">Category</th>
                  <th>Documents</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="text-center" style="vertical-align: middle;">1</td>
                  <td style="vertical-align: middle; font-weight: 600;">ID Proof &amp;<br>Address Proof</td>
                  <td>
                    <div class="checkbox-item">&#9633; Aadhar Card [Compulsory]</div>
                    <div class="checkbox-item">&#9633; PAN Card [Compulsory]</div>
                    <div class="checkbox-item">&#9633; Voter ID</div>
                    <div class="checkbox-item">&#9633; Driving License</div>
                    <div class="checkbox-item">&#9633; Passport</div>
                  </td>
                </tr>
                <tr>
                  <td class="text-center" style="vertical-align: middle;">2</td>
                  <td style="vertical-align: middle; font-weight: 600;">Educational Details</td>
                  <td>
                    <div class="checkbox-item">&#9633; Graduation Mark sheet of final semester / year</div>
                    <div class="checkbox-item">&#9633; Post Graduation - Mark sheet of final semester/year</div>
                    <div class="checkbox-item">&#9633; Any other Degree/Certificate Mark sheet of final semester / year</div>
                  </td>
                </tr>
                <tr>
                  <td class="text-center" style="vertical-align: middle;">3</td>
                  <td style="vertical-align: middle; font-weight: 600;">Medical Fitness</td>
                  <td>
                    <div class="checkbox-item">&#9633; Medical Certificate obtained from a registered Medical Practitioner</div>
                  </td>
                </tr>
              </tbody>
            </table>

            <div style="margin-top: 14px;">
              <p><strong>Note:</strong></p>
              <ol style="margin: 0 0 10px 20px; padding: 0;">
                <li style="margin-bottom: 5px;">All documents should be submitted not later than 10 days from the date of joining, failing which this will be considered as non-compliance.</li>
                <li>All documents should be self-attested Photocopy. Medical Certificate should be submitted Original.</li>
              </ol>

              <p style="margin-top: 12px;">I <strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong> acknowledge and agree to submit all required documents within 10 days of my joining date. Furthermore, I affirm that all submitted documents will be accurate and truthful.</p>

              <div class="acceptance-sign-grid annexure-acceptance-sign-grid">
                <div class="candidate-sign-col">
                  <div class="candidate-sign-space"></div>
                  <div class="candidate-sign-name">${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</div>
                  <div class="candidate-sign-label">Signature</div>
                </div>
                <div class="meta-sign-col">
                  <div class="sign-meta-row"><strong>Place:</strong> Mumbai</div>
                  <div class="sign-meta-row"><strong>Date:</strong> <span class="sign-underline"></span></div>
                </div>
              </div>
            </div>
          </div>
          <div class="page-number-footer">- 7 -</div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 8: Annexure II (Acknowledgement and Acceptance) -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div style="text-align: center; margin-bottom: 24px;">
              <div style="font-size: 18px; font-weight: 900; text-decoration: underline; color: #000000;">ANNEXURE – II</div>
              <div style="font-size: 14px; font-weight: 700; color: #1e293b; margin-top: 4px;">(Acknowledgement and Acceptance of Appointment)</div>
            </div>

            <p style="margin-bottom: 18px;">a. Any change in the joining date must be sent to HR at least 7 days prior to your original joining date.</p>

            <p style="margin-bottom: 20px;">b. I <strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong> have read and understood thoroughly the rules of service and the above terms of my appointment of my service and I do hereby agree with all terms as above and I shall abide by all general rules of service which are now or may thereafter to be in force &amp; accordingly I accept my appointment of my service with you and shall be joining Hertzsoft Technologies Pvt. Ltd. on or before <strong>${joiningDateStr}</strong>.</p>

            <p style="margin-top: 20px; font-weight: 600;">This offer letter is valid subject to the verification of details provided by the candidate.</p>

            <div class="acceptance-sign-grid annexure-acceptance-sign-grid" style="margin-top: 24px;">
              <div class="candidate-sign-col">
                <div class="candidate-sign-space"></div>
                <div class="candidate-sign-name">${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</div>
                <div class="candidate-sign-label">Signature</div>
              </div>
              <div class="meta-sign-col">
                <div class="sign-meta-row"><strong>Place:</strong> Mumbai</div>
                <div class="sign-meta-row"><strong>Date:</strong> <span class="sign-underline"></span></div>
              </div>
            </div>
          </div>
          <div class="page-number-footer">- 8 -</div>
          ${footerOfficeAddressHtml}
        </div>

      </body>
      </html>
    `;
  }

  // 6. Internship Experience Letter Template (2 Pages Pixel-Identical with Authentic Letterhead)
  if (cert.document_type === 'Internship Experience Letter') {
    const relievingRefNo = cert.certificate_number.replace('EXPERIENCE', 'RELIEVING').replace('/EXP/', '/RELIEVING/');
    const greetingName = escapeCertificateHtml(getRecipientGreetingName(cleanCandidateName));
    const relievingDateStr = formatLongDate(cert.end_date || cert.issue_date);
    const internDurationMonths = cert.probation_months || (cert.start_date && cert.end_date ? Math.max(1, Math.round((new Date(cert.end_date) - new Date(cert.start_date)) / (30.44 * 24 * 3600 * 1000))) : 4);
    const durationMonthsStr = `${internDurationMonths} months`;
    const technologiesStr =
      cert.roles_responsibilities && cert.roles_responsibilities.trim() !== defaultRoles.trim()
        ? cert.roles_responsibilities.trim()
        : '';
    const internRoleTitle = /\bintern$/i.test(cert.course_or_domain || '')
      ? cert.course_or_domain
      : `${cert.course_or_domain} Intern`;

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <title>Internship Experience &amp; Relieving Letter - ${cert.candidate_name} - Hertzsoft Technologies</title>
        <style>
          ${sharedDocumentStyles}
        </style>
      </head>
      <body>

        <!-- PAGE 1: Intern Relieving Letter -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div class="meta-row">
              <div>Ref No.: ${relievingRefNo}</div>
              <div>Dated: ${issueDateStr}</div>
            </div>

            <div class="candidate-address-box">
              <strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong><br>
              ${addressHtml}
            </div>

            <div class="subject-heading">
              Sub: Relieve from the post of ${cert.course_or_domain} at Hertzsoft Technologies Pvt. Ltd.
            </div>

            <p><strong>Dear ${greetingName},</strong></p>

            <p class="p-indent">We have received your communication indicating the completion of your internship with our company, effective <strong>${relievingDateStr}</strong>. We would like to express our appreciation for your contributions and dedication during your tenure with us. Your commitment and hard work have been invaluable to the team.</p>

            <p class="p-indent">As per the terms of your internship agreement, we are pleased to inform you that your internship with Hertzsoft Technologies Pvt. Ltd. is concluded on <strong>${relievingDateStr}</strong>. This action is in accordance with the terms and conditions outlined in your appointment letter and Internship Agreement.</p>

            <p class="p-indent">You are required to adhere to the confidentiality clause as outlined in the Internship Agreement, Clause No. 10. This includes maintaining the confidentiality of the company\'s proprietary information, trade secrets, and any other confidential data that you may have accessed during your internship. You are also prohibited from engaging with any customer, client, or vendor of the company, directly or indirectly, for a period of 12 months following the conclusion of your internship.</p>

            <p class="p-indent">Please note that your full and final settlement of compensation, if applicable, will be processed and completed within 45 working days from the issuance of your clearance certificate.</p>

            <p class="p-indent">By accepting this relieving letter, you confirm that you have no outstanding claims or rights against Hertzsoft Technologies Pvt. Ltd., its officers, or employees, except for the settlement mentioned above. Furthermore, you agree not to make any derogatory or disparaging statements or engage in any activities that may harm the reputation of the company, its affiliates, officers, or employees.</p>

            <p class="p-indent">We extend our best wishes to you for your future endeavors. May you continue to achieve success in your career.</p>

            <div style="margin-top: 15px; margin-left: auto; width: 220px; text-align: center;">
              ${stampSrc ? `<img src="${stampSrc}" style="height: 62px; display: block; margin: 0 auto 2px auto;" alt="Official Stamp & Signature" />` : ''}
              <div style="border-top: 1.8px solid #000000; width: 100%; margin: 2px 0 4px 0;"></div>
              <strong style="font-size: 13.5px; letter-spacing: 0.5px; color: #000000;">TAHSEEN S. GHATTE</strong><br>
              <span style="font-size: 12.5px; color: #000000;">Chief Executive Officer</span>
            </div>
          </div>
          ${footerOfficeAddressHtml}
        </div>

        <!-- PAGE 2: Internship Experience Certificate (TO WHOMSOEVER IT MAY CONCERN) -->
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div class="meta-row">
              <div>Ref No.: ${cert.certificate_number}</div>
              <div>Dated: ${issueDateStr}</div>
            </div>

            <div style="text-align: center; margin: 24px 0 26px 0;">
              <span style="font-size: 17px; font-weight: 800; text-decoration: underline; letter-spacing: 0.5px; color: #000000;">TO WHOMSOEVER IT MAY CONCERN</span>
            </div>

            <p class="p-indent">This is to certify that <strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong> worked as an Intern for the position of <strong>${escapeCertificateHtml(internRoleTitle)}</strong> for <strong>${durationMonthsStr}</strong> starting from <strong>${joiningDateStr}</strong>, till <strong>${relievingDateStr}</strong> at Hertzsoft Technologies Pvt. Ltd.</p>

            ${technologiesStr
              ? `<p class="p-indent"><strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong> worked on skills and technologies such as <strong>${escapeCertificateHtml(technologiesStr)}</strong> during ${pronounPossessive} working period.</p>`
              : `<p class="p-indent"><strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong> diligently carried out all assigned tasks and responsibilities during ${pronounPossessive} internship period.</p>`}

            <p class="p-indent">In this period, ${pronounSubjectLower} has shown full Sincerity, Dedication and Hard Work towards ${pronounPossessive} concerned job, which has helped in improving the management &amp; status of the company.</p>

            <p class="p-indent">This is to inform you that <strong>${genderHonorificUpper} ${cleanCandidateName.toUpperCase()}</strong> has been relieved of all ${pronounPossessive} duties. We wish ${pronounObject} good luck and a great future ahead.</p>

            <div style="margin-top: 35px; margin-left: auto; width: 220px; text-align: center;">
              ${stampSrc ? `<img src="${stampSrc}" style="height: 62px; display: block; margin: 0 auto 2px auto;" alt="Official Stamp & Signature" />` : ''}
              <div style="border-top: 1.8px solid #000000; width: 100%; margin: 2px 0 4px 0;"></div>
              <strong style="font-size: 13.5px; letter-spacing: 0.5px; color: #000000;">TAHSEEN S. GHATTE</strong><br>
              <span style="font-size: 12.5px; color: #000000;">Chief Executive Officer</span>
            </div>
          </div>
          ${footerOfficeAddressHtml}
        </div>

      </body>
      </html>
    `;
  }

  // 7. Official Office Memorandum Template (Employee or Intern - 1:1 Authentic Letterhead)
  if (cert.document_type === 'Memo') {
    const memoSubject = cert.subject && cert.subject.trim()
      ? cert.subject.trim()
      : 'Official Warning Regarding Repeated Late Reporting to Office';
    const defaultObservation = `It has been observed by the management that you have repeatedly failed to report to the office at the prescribed reporting time over the past 15 days. Such repeated instances of late arrival reflect non-compliance with the organization's attendance and punctuality standards and may adversely affect operational efficiency, work schedules, and team productivity.`;
    const memoObservationText = cert.observation && cert.observation.trim()
      ? cert.observation.trim()
      : defaultObservation;
    const defaultMemoInstructions = [
      'Strictly adhere to the prescribed office timings with immediate effect.',
      'Maintain regularity, punctuality, and professional discipline.',
      'Inform the management in advance in case of any unavoidable delay.',
      'Submit a written explanation regarding your repeated late arrivals within two working days of receiving this memorandum.'
    ];
    const customInstructions = parseCertificateRoleLines(cert.roles_responsibilities, defaultRoles);
    const instructionItems = customInstructions.length > 0 ? customInstructions : defaultMemoInstructions;
    const relationshipTerm = isInternRecipient ? 'internship' : 'employment';
    const recordTerm = isInternRecipient ? 'intern' : 'employee';
    const ackRoleLabel = isInternRecipient ? 'Intern' : 'Employee';

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <title>Office Memorandum - ${escapeCertificateHtml(cert.candidate_name)} - Hertzsoft Technologies</title>
        <style>
          ${sharedDocumentStyles}
        </style>
      </head>
      <body>
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div style="text-align: center; font-size: 16.5px; font-weight: 800; letter-spacing: 0.5px; color: #000000; margin: 0 0 12px 0; text-decoration: underline;">
              OFFICE MEMORANDUM
            </div>

            <div class="meta-row">
              <div>Ref No.: ${cert.certificate_number}</div>
              <div>Dated: ${issueDateStr}</div>
            </div>

            <div class="candidate-address-box">
              <strong>${genderHonorificUpper} ${escapeCertificateHtml(cleanCandidateName.toUpperCase())}</strong><br>
              ${addressHtml}
            </div>

            <div class="subject-heading">
              Sub: ${escapeCertificateHtml(memoSubject)}
            </div>

            <p><strong>${genderHonorific} ${escapeCertificateHtml(cleanCandidateName)},</strong></p>

            <p>${escapeCertificateHtml(memoObservationText)}</p>

            <p style="margin-bottom: 4px;">You are hereby instructed to:</p>
            <ul class="bullet-list" style="margin-top: 2px;">
              ${instructionItems.map((item) => `<li>${escapeCertificateHtml(item)}</li>`).join('\n              ')}
            </ul>

            <p>This memorandum shall serve as a formal written warning. Any recurrence of such conduct or failure to demonstrate satisfactory improvement may result in further disciplinary action in accordance with the company's policies and applicable ${relationshipTerm} terms.</p>

            <p>A copy of this memorandum will be maintained in your official ${recordTerm} records. The management expects your immediate cooperation and corrective action in this matter.</p>

            <div style="margin-top: 14px;">
              ${stampSrc ? `<img src="${stampSrc}" class="ceo-stamp-img" alt="Official Stamp & Signature" />` : '<div style="height: 50px;"></div>'}
              <strong>TAHSEEN S. GHATTE</strong><br>
              Chief Executive Officer
            </div>

            <div style="margin-top: auto; padding-top: 12px; padding-bottom: 3mm;">
              <table style="width: 100%; border-collapse: collapse; font-size: 12px; color: #000000;">
                <tr>
                  <td style="border: 1px solid #000000; padding: 7px 10px; line-height: 1.4;">
                    <strong>${ackRoleLabel} Acknowledgement:</strong> I hereby acknowledge receipt of this memorandum.
                  </td>
                  <td style="border: 1px solid #000000; padding: 7px 10px; width: 42%; vertical-align: top;">
                    <strong>Dated Signature of ${ackRoleLabel}:</strong>
                  </td>
                </tr>
              </table>
            </div>
          </div>
          ${footerOfficeAddressHtml}
        </div>
      </body>
      </html>
    `;
  }

  // 8. Appreciation Letter Template (Employee or Intern - 1:1 Authentic Letterhead)
  if (cert.document_type === 'Appreciation Letter') {
    const appreciationSubject = cert.subject && cert.subject.trim()
      ? cert.subject.trim()
      : 'Appreciation for Outstanding Performance and Contribution';
    const customAppreciationNote = formatCertificateRolesBlock(cert.roles_responsibilities, { ignoreText: defaultRoles });
    const extraNoteHtml = customAppreciationNote.isEmpty
      ? ''
      : (customAppreciationNote.useBullets && customAppreciationNote.items.length > 0
          ? `<ul class="bullet-list" style="margin-top: 2px;">
              ${customAppreciationNote.items.map((item) => `<li>${escapeCertificateHtml(item)}</li>`).join('\n              ')}
            </ul>`
          : `<p>${escapeCertificateHtml(customAppreciationNote.text)}</p>`);

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <title>Appreciation Letter - ${escapeCertificateHtml(cert.candidate_name)} - Hertzsoft Technologies</title>
        <style>
          ${sharedDocumentStyles}
        </style>
      </head>
      <body>
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div class="meta-row">
              <div>Ref No.: ${cert.certificate_number}</div>
              <div>Dated: ${issueDateStr}</div>
            </div>

            <div class="candidate-address-box">
              <strong>${genderHonorificUpper} ${escapeCertificateHtml(cleanCandidateName.toUpperCase())}</strong><br>
              ${addressHtml}
            </div>

            <div class="subject-heading">
              Sub: ${escapeCertificateHtml(appreciationSubject)}
            </div>

            <p><strong>${genderHonorific} ${escapeCertificateHtml(cleanCandidateName)},</strong></p>

            <p>On behalf of Hertzsoft Technologies Pvt. Ltd., we would like to express our sincere appreciation for your dedication, commitment, and valuable contribution to the organization.</p>

            <p>Your professionalism, technical expertise, sense of responsibility, and consistent efforts towards achieving organizational objectives are highly appreciated by the management.</p>

            ${extraNoteHtml}

            <p>Your ability to undertake responsibilities, maintain quality standards, collaborate effectively with team members, and demonstrate a proactive approach towards work reflects your commitment to professional excellence.</p>

            <p>We acknowledge and appreciate your efforts in contributing to the growth and success of Hertzsoft Technologies Pvt. Ltd. Your dedication and positive attitude serve as an encouragement to your fellow team members.</p>

            <p>We look forward to your continued contribution and wish you greater success in your professional journey.</p>

            <div style="margin-top: 24px;">
              ${stampSrc ? `<img src="${stampSrc}" class="ceo-stamp-img" alt="Official Stamp & Signature" />` : '<div style="height: 50px;"></div>'}
              <strong>TAHSEEN S. GHATTE</strong><br>
              Chief Executive Officer
            </div>
          </div>
          ${footerOfficeAddressHtml}
        </div>
      </body>
      </html>
    `;
  }

  // 9. Termination Letter Template (Employee or Intern - 1:1 Authentic Letterhead)
  if (cert.document_type === 'Termination Letter') {
    const effectiveDateStr = formatLongDate(cert.start_date || cert.issue_date);
    const lastWorkingDateStr = formatLongDate(cert.end_date || cert.start_date || cert.issue_date);
    const relationshipLabelLower = isInternRecipient ? 'internship' : 'employment';
    const agreementLabel = isInternRecipient ? 'Internship Agreement' : 'Employment Agreement';
    const settlementItemLabel = isInternRecipient
      ? 'any outstanding stipend, applicable notice terms'
      : 'outstanding salary, applicable notice pays';
    const terminationSubject = cert.subject && cert.subject.trim()
      ? cert.subject.trim()
      : `Termination of ${relationshipLabelLower} at Hertzsoft Technologies Pvt. Ltd.`;
    const terminationReason =
      cert.roles_responsibilities && cert.roles_responsibilities.trim() !== defaultRoles.trim()
        ? cert.roles_responsibilities.trim()
        : (cert.performance_rating || 'misconduct and non-compliance with company policies');

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <title>Termination Letter - ${escapeCertificateHtml(cert.candidate_name)} - Hertzsoft Technologies</title>
        <style>
          ${sharedDocumentStyles}
        </style>
      </head>
      <body>
        <div class="page">
          ${letterheadBg ? `<img src="${letterheadBg}" class="letterhead-bg" alt="Hertzsoft Letterhead" />` : ''}
          <div class="page-content">
            <div class="meta-row">
              <div>Ref No.: ${cert.certificate_number}</div>
              <div>Dated: ${issueDateStr}</div>
            </div>

            <div class="candidate-address-box">
              <strong>${genderHonorificUpper} ${escapeCertificateHtml(cleanCandidateName.toUpperCase())}</strong><br>
              ${addressHtml}
            </div>

            <div class="subject-heading">
              Sub: ${escapeCertificateHtml(terminationSubject)}
            </div>

            <p><strong>${genderHonorific} ${escapeCertificateHtml(cleanCandidateName)},</strong></p>

            <p>This letter serves as formal notification of the management’s decision to terminate your ${relationshipLabelLower} as <strong>${escapeCertificateHtml(cert.course_or_domain)}</strong> with Hertzsoft Technologies Pvt. Ltd. on account of <strong>${escapeCertificateHtml(terminationReason)}</strong>.</p>

            <p>Your ${relationshipLabelLower} will cease with effect from <strong>${effectiveDateStr}</strong>, and your last working day will be <strong>${lastWorkingDateStr}</strong>. The termination and applicable notice period or pay in lieu of notice shall be governed by your appointment letter, ${agreementLabel} and applicable law.</p>

            <p>You are required to complete the handover of all assigned projects, responsibilities, documents and official data, return all company assets and complete the prescribed exit and clearance formalities.</p>

            <p>Your full and final settlement, including ${settlementItemLabel} and other eligible dues, will be processed in accordance with your ${relationshipLabelLower} terms and applicable statutory timelines.</p>

            <p>You are required to continue to comply with applicable confidentiality, intellectual property and non-disclosure obligations. After your last working day, you shall no longer be authorized to represent the company or act on its behalf.</p>

            <p>We wish you success in your future endeavors.</p>

            <div style="margin-top: 22px;">
              ${stampSrc ? `<img src="${stampSrc}" class="ceo-stamp-img" alt="Official Stamp & Signature" />` : '<div style="height: 50px;"></div>'}
              <strong>TAHSEEN S. GHATTE</strong><br>
              Chief Executive Officer
            </div>
          </div>
          ${footerOfficeAddressHtml}
        </div>
      </body>
      </html>
    `;
  }

  // 4. Appointment Letter Template (Fallback / Legacy)
  if (cert.document_type === 'Appointment Letter') {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Appointment Letter - ${cert.candidate_name}</title>
        <style>
          body { font-family: 'Helvetica Neue', Arial, sans-serif; background: #f3f4f6; margin: 0; padding: 40px; display: flex; justify-content: center; }
          .letter { width: 750px; background: white; padding: 50px 60px; box-shadow: 0 10px 25px rgba(0,0,0,0.1); line-height: 1.6; color: #1f2937; position: relative; }
          .header { border-bottom: 2px solid #2563eb; padding-bottom: 20px; margin-bottom: 25px; display: flex; justify-content: space-between; align-items: flex-start; }
          .logo { font-size: 24px; font-weight: 800; color: #1e3a8a; letter-spacing: 1px; }
          .tagline { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; }
          .meta { font-size: 12px; color: #475569; text-align: right; }
          .title-badge { display: inline-block; background: #eff6ff; color: #1d4ed8; padding: 4px 12px; border-radius: 4px; font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 20px; border: 1px solid #bfdbfe; }
          .salutation { font-size: 15px; font-weight: 700; margin-bottom: 15px; }
          .content { font-size: 14px; margin-bottom: 16px; text-align: justify; text-justify: inter-word; text-align-last: left; overflow-wrap: break-word; }
          .highlight { font-weight: 700; color: #1e3a8a; }
          .info-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 15px; margin: 20px 0; font-size: 13px; }
          .info-row { display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px dashed #e2e8f0; }
          .info-row:last-child { border-bottom: none; }
          .info-label { font-weight: 600; color: #64748b; }
          .info-val { font-weight: 700; color: #0f172a; }
          .footer { margin-top: 40px; border-top: 1px solid #e2e8f0; padding-top: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
          .sign-block { font-size: 13px; color: #475569; }
          .verify-pill { font-size: 11px; color: #94a3b8; font-family: monospace; }
          @media print { body { padding: 0; background: none; } .letter { box-shadow: none; padding: 30px; } }
        </style>
      </head>
      <body>
        <div class="letter">
          <div class="header">
            <div>
              <div class="logo">HERTZSOFT TECHNOLOGIES</div>
              <div class="tagline">Enterprise Software Development & Digital Solutions</div>
            </div>
            <div class="meta">
              <strong>Date:</strong> ${new Date(cert.issue_date).toLocaleDateString('en-GB')}<br>
              <strong>Ref No:</strong> ${cert.certificate_number}
            </div>
          </div>

          <div class="title-badge">Letter of Appointment</div>

          <div class="salutation">To: ${cert.candidate_name}</div>

          <div class="content">
            We are pleased to formally confirm your appointment at <strong>Hertzsoft Technologies</strong> as a <span class="highlight">${cert.course_or_domain}</span>. This letter confirms your technical engagement, responsibilities, and official tenure with our software engineering operations.
          </div>

          <div class="info-box">
            <div class="info-row">
              <span class="info-label">Appointee Name:</span>
              <span class="info-val">${cert.candidate_name}</span>
            </div>
            <div class="info-row">
              <span class="info-label">Designation / Role:</span>
              <span class="info-val">${cert.course_or_domain}</span>
            </div>
            <div class="info-row">
              <span class="info-label">Effective Date of Appointment:</span>
              <span class="info-val">${cert.start_date ? new Date(cert.start_date).toLocaleDateString('en-GB') : new Date(cert.issue_date).toLocaleDateString('en-GB')}</span>
            </div>
            ${cert.end_date ? `
            <div class="info-row">
              <span class="info-label">Scheduled Completion / Tenure:</span>
              <span class="info-val">${new Date(cert.end_date).toLocaleDateString('en-GB')}</span>
            </div>` : ''}
            ${cert.stipend ? `
            <div class="info-row">
              <span class="info-label">Monthly Compensation / Stipend:</span>
              <span class="info-val">INR ${Number(cert.stipend).toLocaleString('en-IN')}/- per month</span>
            </div>` : ''}
            <div class="info-row">
              <span class="info-label">Verification Serial ID:</span>
              <span class="info-val">${cert.certificate_number}</span>
            </div>
          </div>

          <div class="content">
            <strong>Official Academic / Administrative Note:</strong> This document is issued upon request to serve as authentic proof of appointment for university, college, educational institution submissions, academic NOC approvals, or other administrative verification purposes.
          </div>

          <div class="content">
            We look forward to your valuable contributions, innovation, and continued dedication towards our engineering milestones and client deliverables.
          </div>

          <div class="footer">
            <div class="sign-block">
              Sincerely,<br><br>
              <strong>Director of Human Resources & Operations</strong><br>
              Hertzsoft Technologies
            </div>
            <div class="verify-pill">
              Verify ID: ${cert.certificate_number}
            </div>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  // 5. General Certificate Template (Internship, Course, Training)
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <title>${cert.document_type} - ${cert.candidate_name}</title>
      <style>
        body { font-family: 'Georgia', serif; background: #f3f4f6; margin: 0; padding: 40px; display: flex; justify-content: center; }
        .certificate { width: 850px; background: white; padding: 50px; border: 8px double #1e3a8a; box-shadow: 0 10px 25px rgba(0,0,0,0.1); position: relative; text-align: center; }
        .logo { font-size: 32px; font-weight: bold; color: #1e3a8a; letter-spacing: 2px; }
        .sublogo { font-size: 14px; color: #6b7280; margin-bottom: 30px; text-transform: uppercase; letter-spacing: 1px; }
        .title { font-size: 28px; color: #111827; margin: 20px 0; text-transform: uppercase; font-weight: bold; }
        .subtitle { font-size: 16px; color: #4b5563; }
        .candidate-name { font-size: 34px; color: #1e3a8a; font-weight: bold; margin: 25px 0; border-bottom: 2px solid #e5e7eb; display: inline-block; padding: 0 40px 10px; }
        .body-text { font-size: 18px; color: #374151; line-height: 1.6; max-width: 700px; margin: 0 auto; }
        .highlight { font-weight: bold; color: #111827; }
        .footer { margin-top: 60px; display: flex; justify-content: space-between; align-items: flex-end; padding: 0 30px; }
        .sign { border-top: 1px solid #9ca3af; width: 180px; padding-top: 5px; font-size: 14px; color: #4b5563; }
        .cert-id { position: absolute; bottom: 15px; left: 50px; font-size: 12px; color: #9ca3af; }
        @media print { body { padding: 0; background: none; } .certificate { box-shadow: none; border: 4px double #1e3a8a; } }
      </style>
    </head>
    <body>
      <div class="certificate">
        <div class="logo">HERTZSOFT TECHNOLOGIES</div>
        <div class="sublogo">Enterprise Software Development & Digital Solutions</div>
        <div class="title">${cert.document_type}</div>
        <div class="subtitle">This is proudly presented to</div>
        <div class="candidate-name">${cert.candidate_name}</div>
        <div class="body-text">
          For successfully completing the corporate internship and software engineering requirements in 
          <span class="highlight">${cert.course_or_domain}</span> with a performance rating of 
          <span class="highlight">${cert.performance_rating}</span>.
        </div>
        <div class="footer">
          <div class="sign">Issue Date: <strong>${new Date(cert.issue_date).toLocaleDateString()}</strong></div>
          <div class="sign">Authorized Signatory<br><strong>Hertzsoft Technologies</strong></div>
        </div>
        <div class="cert-id">Verification ID: ${cert.certificate_number}</div>
      </div>
    </body>
    </html>
  `;
};

