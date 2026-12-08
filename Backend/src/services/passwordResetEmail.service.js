import nodemailer from 'nodemailer';

const escapeHtml = (value = '') => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

export async function sendPasswordResetEmail({ recipient, name, resetUrl }) {
  const required = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) {
    const error = new Error(`Password recovery email is unavailable: missing ${missing.join(', ')}.`);
    error.code = 'EMAIL_NOT_CONFIGURED';
    throw error;
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const secureSetting = String(process.env.SMTP_SECURE || '').trim().toLowerCase();
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465 || ['true', 'ssl', 'smtps'].includes(secureSetting),
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });

  const greeting = escapeHtml(name || 'Administrator');
  const safeUrl = escapeHtml(resetUrl);
  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: recipient,
    subject: 'Reset your Hertzsoft ERP password',
    text: `Hello ${name || 'Administrator'},\n\nUse this one-time link to reset your Hertzsoft ERP password. It expires in 15 minutes:\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;color:#19324D;line-height:1.6;max-width:600px"><p>Hello ${greeting},</p><p>We received a request to reset your Hertzsoft ERP password. This link expires in 15 minutes and can be used once.</p><p><a href="${safeUrl}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#0077B6;color:#fff;text-decoration:none">Reset password</a></p><p>If you did not request this, you can ignore this email.</p><p>Hertzsoft ERP</p></div>`
  });
}
