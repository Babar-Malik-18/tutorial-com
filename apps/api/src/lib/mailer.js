import nodemailer from "nodemailer";

/**
 * Email delivery (M1-FE-3, M1-FE-6, D12).
 * - With SMTP_HOST configured, messages go out through nodemailer (any SMTP provider, or Mailpit locally).
 * - Without it, the development mailer only keeps the last messages in memory and nothing is sent. Both
 *   expose the same `send(message)`; the in-memory one also exposes `outbox` for tests and local development.
 * A message is `{ to, kind: "verify" | "reset", code?, token? }`; the wording lives in `renderMessage`.
 */

/** Builds the subject and plain-text body. Never logs or returns anything but the message text. */
export function renderMessage(message, webOrigin) {
  if (message.kind === "verify") {
    return {
      subject: "Your Tutorial.com verification code",
      text: `Your Tutorial.com verification code is ${message.code}.\n\nIt expires in 15 minutes. If you did not create an account, you can ignore this email.`,
    };
  }
  if (message.kind === "reset") {
    const link = `${webOrigin}/reset-password?token=${encodeURIComponent(message.token)}`;
    return {
      subject: "Reset your Tutorial.com password",
      text: `Use this link to choose a new password (valid for 30 minutes, single use):\n\n${link}\n\nIf you did not ask for this, you can ignore this email and your password stays the same.`,
    };
  }
  throw new Error(`Unknown message kind: ${message.kind}`);
}

export function createDevMailer() {
  const outbox = [];
  return {
    outbox,
    delivers: false,
    async send(message) {
      outbox.unshift({ ...message, sentAt: new Date().toISOString() });
      outbox.length = Math.min(outbox.length, 50);
    },
  };
}

/** `transport` is injectable so tests can use nodemailer's in-process JSON transport. */
export function createSmtpMailer(config, transport = nodemailer.createTransport({
  host: config.SMTP_HOST,
  port: config.SMTP_PORT,
  secure: config.SMTP_SECURE,
  auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASS } : undefined,
})) {
  return {
    delivers: true,
    async send(message) {
      const { subject, text } = renderMessage(message, config.WEB_ORIGIN);
      await transport.sendMail({ from: config.MAIL_FROM, to: message.to, subject, text });
    },
  };
}

export const createMailer = (config) => (config.SMTP_HOST ? createSmtpMailer(config) : createDevMailer());
