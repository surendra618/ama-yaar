const nodemailer = require('nodemailer');
const env = require('./env');

let transporter = null;

function isPlaceholderEmail(email) {
  if (!email || typeof email !== 'string') return true;
  const normalized = email.trim().toLowerCase();
  return (
    !normalized.includes('@') ||
    !normalized.includes('.') ||
    normalized.includes('@guest.') ||
    normalized.includes('@mobile.')
  );
}

function getTransporter() {
  if (!env.smtp.host || !env.smtp.user || !env.smtp.pass) return null;

  if (!transporter) {
    const isGmail = env.smtp.host.includes('gmail.com');
    const cleanUser = env.smtp.user.trim();
    const cleanPass = env.smtp.pass.replace(/\s+/g, '');
    transporter = nodemailer.createTransport(
      isGmail
        ? {
            service: 'gmail',
            auth: { user: cleanUser, pass: cleanPass },
            tls: { rejectUnauthorized: false },
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 15000,
          }
        : {
            host: env.smtp.host.trim(),
            port: env.smtp.port,
            secure: env.smtp.port === 465,
            auth: { user: cleanUser, pass: cleanPass },
            tls: { rejectUnauthorized: false },
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 15000,
          }
    );
  }
  return transporter;
}

/**
 * Sends an email using configured SMTP transporter.
 */
async function sendEmail({ to, subject, html, text }) {
  if (isPlaceholderEmail(to)) {
    console.warn(`[mailer] Skipped invalid or placeholder recipient "${to}" for "${subject}"`);
    return { skipped: true, error: 'Recipient email is missing or a placeholder address' };
  }

  const t = getTransporter();
  if (!t) {
    console.warn(`[mailer] SMTP not configured — skipped email to ${to}: "${subject}"`);
    return { skipped: true, error: 'SMTP configuration is missing in backend .env' };
  }

  const sender = env.smtp.user.trim();
  try {
    const info = await t.sendMail({
      from: `"AMA-YAAR" <${sender}>`,
      replyTo: sender,
      to: to.trim(),
      subject,
      text: text || html?.replace(/<[^>]+>/g, ' '),
      html,
    });
    return { skipped: false, messageId: info.messageId };
  } catch (err) {
    console.error(`[mailer] Failed to send email to ${to}:`, err.message);
    return { skipped: true, error: err.message };
  }
}

module.exports = { sendEmail, isPlaceholderEmail };
