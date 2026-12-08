import pool from '../models/db.js';
import { getCertificateById, getCertificateHtml } from './certificate.service.js';

const escapeHtml = (value = '') => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const DOCUMENT_EMAIL_TEMPLATES = {
  'Offer Letter': {
    subject: 'Employment Offer Letter',
    message: (role) => `We are pleased to share your employment offer${role ? ` for the ${role} role` : ''}. Please review the attached offer letter and its terms, and contact Human Resources if you need clarification.`
  },
  'Internship Offer Letter': {
    subject: 'Internship Offer Letter',
    message: (role) => `We are pleased to share your internship offer${role ? ` for the ${role} role` : ''}. Please review the attached offer letter and internship terms, and contact Human Resources if you have questions.`
  },
  'Experience Letter': {
    subject: 'Employment Experience Letter',
    message: () => 'Please find your employment experience letter attached. Review the employment details and contact Human Resources if you need any correction.'
  },
  'Internship Experience Letter': {
    subject: 'Internship Experience Letter',
    message: () => 'Please find your internship experience letter attached. Review the internship details and contact Human Resources if you need any correction.'
  },
  'Appraisal Letter': {
    subject: 'Performance Appraisal Letter',
    message: () => 'Please find your performance appraisal letter attached. It contains the appraisal and compensation details for your records. Contact Human Resources if you need clarification.'
  },
  'Employment Letter': {
    subject: 'Employment Confirmation Letter',
    message: () => 'Please find your employment confirmation letter attached for your records. Contact Human Resources if you need any clarification.'
  },
  'Salary Slip': {
    subject: 'Monthly Salary Slip',
    message: (_role, isIntern) => isIntern
      ? 'Salary slips are issued only to core staff. Please contact Human Resources.'
      : 'Please find your salary slip attached. It contains your pay period, paid days, earnings, deductions, and net pay. Contact Human Resources if any payroll detail needs correction.'
  },
  Memo: {
    subject: (isIntern) => isIntern ? 'Internship Memorandum' : 'Official Staff Memorandum',
    message: (_role, isIntern) => `Please find the official memorandum attached to your ${isIntern ? 'internship' : 'employment'} records. Kindly review its contents and contact Human Resources if you need clarification.`
  },
  'Appreciation Letter': {
    subject: 'Appreciation Letter',
    message: (_role, isIntern) => `Please find your appreciation letter attached. We appreciate your contribution during your ${isIntern ? 'internship' : 'employment'} and are sharing this letter for your records.`
  },
  'Termination Letter': {
    subject: (isIntern) => isIntern ? 'Internship Termination Notice' : 'Employment Termination Notice',
    message: (_role, isIntern) => `Please find the official ${isIntern ? 'internship' : 'employment'} notice attached. Kindly review the effective and last working dates, and contact Human Resources regarding any questions or required handover.`
  }
};

const buildDocumentEmail = ({ documentType, serial, candidateName, role, isIntern }) => {
  const template = DOCUMENT_EMAIL_TEMPLATES[documentType];
  const context = isIntern ? 'internship records' : 'employment records';
  const detail = documentType || 'Official Document';
  const message = template?.message(role, isIntern)
    || `Please find the attached ${detail.toLowerCase()} issued by Hertzsoft Technologies for your ${context}. Contact Human Resources if you have any questions.`;
  const subjectLabel = typeof template?.subject === 'function' ? template.subject(isIntern) : template?.subject;
  const subject = `${subjectLabel || detail} | ${serial}`;
  const name = candidateName || (isIntern ? 'Intern' : 'Team Member');
  const text = [
    `Dear ${name},`,
    '',
    message,
    '',
    `Document reference: ${serial}`,
    '',
    'Regards,',
    'Human Resources',
    'Hertzsoft Technologies Pvt. Ltd.'
  ].join('\n');
  const html = `
    <div style="font-family:Arial,sans-serif;color:#19324D;line-height:1.6;max-width:640px">
      <p>Dear ${escapeHtml(name)},</p>
      <p>${escapeHtml(message)}</p>
      <p><strong>Document reference:</strong> ${escapeHtml(serial)}</p>
      <p>Regards,<br /><strong>Human Resources</strong><br />Hertzsoft Technologies Pvt. Ltd.</p>
    </div>`;
  return { subject, text, html };
};

const logDelivery = async ({ certificateId, recipient, subject, status, errorMessage, userId }) => {
  try {
    await pool.query(
      `INSERT INTO certificate_email_logs
        (certificate_id, recipient_email, subject, delivery_status, error_message, sent_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [certificateId, recipient, subject, status, errorMessage || null, userId || null]
    );
  } catch (error) {
    console.warn('Could not save certificate email delivery log:', error.message);
  }
};

export const sendCertificateEmail = async (certificateId, userId = null) => {
  const certificate = await getCertificateById(certificateId);
  const recipient = String(certificate.candidate_email || '').trim();
  if (!recipient) {
    const error = new Error('This document has no recipient email address. Update the employee/intern email and issue a new document.');
    error.statusCode = 400;
    error.code = 'RECIPIENT_EMAIL_MISSING';
    throw error;
  }

  const documentType = certificate.document_type || 'Official Document';
  const serial = certificate.certificate_number || certificateId;
  const isIntern = certificate.employee_type === 'Intern' || String(serial).startsWith('HRI');
  const recipientType = isIntern ? 'Intern' : 'Core Staff';
  const { subject, text: plainText, html: htmlBody } = buildDocumentEmail({
    documentType,
    serial,
    candidateName: certificate.candidate_name,
    role: certificate.course_or_domain,
    isIntern
  });

  try {
    const requiredEnv = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'];
    const missing = requiredEnv.filter((name) => !process.env[name]);
    if (missing.length) {
      const error = new Error(`Email sending is not configured. Set ${missing.join(', ')} in the backend environment.`);
      error.statusCode = 503;
      error.code = 'EMAIL_NOT_CONFIGURED';
      throw error;
    }

    const html = await getCertificateHtml(certificateId);
    const puppeteerModule = await import('puppeteer');
    const browser = await puppeteerModule.default.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    let pdf;
    try {
      const page = await browser.newPage();
      const emailPdfHtml = html.replace(/@import\s+url\([^;]+\);?/gi, '');
      await page.setContent(emailPdfHtml, { waitUntil: 'load', timeout: 30000 });
      await page.emulateMediaType('print');
      pdf = await page.pdf({
        format: 'A4',
        printBackground: true,
        preferCSSPageSize: true,
        margin: { top: 0, right: 0, bottom: 0, left: 0 }
      });
    } finally {
      await browser.close();
    }

    const nodemailerModule = await import('nodemailer');
    const nodemailer = nodemailerModule.default || nodemailerModule;
    const smtpPort = Number(process.env.SMTP_PORT || 587);
    const secureSetting = String(process.env.SMTP_SECURE || '').trim().toLowerCase();
    const smtpSecure = smtpPort === 465 || ['true', 'ssl', 'smtps'].includes(secureSetting);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: smtpPort,
      secure: smtpSecure,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    });
    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: recipient,
      subject,
      text: plainText,
      html: htmlBody,
      attachments: [{
        filename: `${String(documentType).replace(/[^a-z0-9-_]+/gi, '-')}-${String(serial).replace(/[^a-z0-9-_]+/gi, '-')}.pdf`,
        content: pdf,
        contentType: 'application/pdf'
      }]
    });

    await logDelivery({ certificateId, recipient, subject, status: 'Sent', userId });
    return { recipient, subject, document_type: documentType, recipient_type: recipientType, message_id: info.messageId };
  } catch (error) {
    await logDelivery({
      certificateId,
      recipient,
      subject,
      status: 'Failed',
      errorMessage: error.message,
      userId
    });
    if (!error.statusCode) {
      error.statusCode = 502;
      error.code = 'EMAIL_DELIVERY_FAILED';
      error.message = `Email could not be sent: ${error.message}`;
    }
    throw error;
  }
};

