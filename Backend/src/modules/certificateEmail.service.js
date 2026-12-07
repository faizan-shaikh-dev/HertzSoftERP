import pool from '../config/db.js';
import { getCertificateById, getCertificateHtml } from './certificate.service.js';

const escapeHtml = (value = '') => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const documentSummary = (documentType, isIntern) => {
  const subjectNames = {
    'Offer Letter': 'Your offer letter',
    'Internship Offer Letter': 'Your internship offer letter',
    'Experience Letter': 'Your experience letter',
    'Internship Experience Letter': 'Your internship experience letter',
    'Appraisal Letter': 'Your appraisal letter',
    'Employment Letter': 'Your employment confirmation letter',
    Memo: 'An official memorandum',
    'Appreciation Letter': 'Your appreciation letter',
    'Termination Letter': 'An official employment notice'
  };
  const detail = subjectNames[documentType] || `Your ${String(documentType || 'official').toLowerCase()}`;
  const context = isIntern ? 'internship records' : 'employment records';
  return { detail, context };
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
  const { detail, context } = documentSummary(documentType, isIntern);
  const subject = `${documentType} | ${serial}`;
  const plainText = [
    `Dear ${certificate.candidate_name || (isIntern ? 'Intern' : 'Team Member')},`,
    '',
    `Please find attached ${detail.toLowerCase()} issued by Hertzsoft Technologies.`,
    `Document reference: ${serial}`,
    `This document is provided for your ${context}.`,
    '',
    'Please contact Human Resources if you have any questions.',
    '',
    'Regards,',
    'Human Resources',
    'Hertzsoft Technologies Pvt. Ltd.'
  ].join('\n');
  const htmlBody = `
    <div style="font-family:Arial,sans-serif;color:#19324D;line-height:1.6;max-width:640px">
      <p>Dear ${escapeHtml(certificate.candidate_name || (isIntern ? 'Intern' : 'Team Member'))},</p>
      <p>Please find attached ${escapeHtml(detail.toLowerCase())} issued by Hertzsoft Technologies.</p>
      <p><strong>Document reference:</strong> ${escapeHtml(serial)}<br />
      This document is provided for your ${escapeHtml(context)}.</p>
      <p>Please contact Human Resources if you have any questions.</p>
      <p>Regards,<br /><strong>Human Resources</strong><br />Hertzsoft Technologies Pvt. Ltd.</p>
    </div>`;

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
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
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
