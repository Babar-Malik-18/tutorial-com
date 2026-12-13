import nodemailer from "nodemailer";

/**
 * Email delivery (M1-FE-3, M1-FE-6, D12).
 * - With SMTP_HOST configured, messages go out through nodemailer (any SMTP provider, or Mailpit locally).
 * - Without it, the development mailer only keeps the last messages in memory and nothing is sent. Both
 *   expose the same `send(message)`; the in-memory one also exposes `outbox` for tests and local development.
 * A message is `{ to, kind: "verify" | "reset" | "email-change" | "email-changed" | "notification", code?, token?, newEmail?, title?, body?, href? }`; the wording lives in `renderMessage`.
 */

const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c]);

/** A simple branded HTML email that reads well in every mail client (tables and inline styles only). */
function layout({ heading, intro, code, button, outro }) {
  const codeBlock = code ? `<p style="margin:24px 0;font-size:32px;font-weight:700;letter-spacing:8px;color:#0f172a;text-align:center">${escapeHtml(code)}</p>` : "";
  const buttonBlock = button ? `<p style="margin:24px 0;text-align:center"><a href="${escapeHtml(button.href)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 24px;border-radius:10px">${escapeHtml(button.label)}</a></p><p style="margin:0 0 16px;font-size:12px;color:#64748b;word-break:break-all">Or open this link: ${escapeHtml(button.href)}</p>` : "";
  return `<!doctype html><html><body style="margin:0;background:#f8fafc;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#475569">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px">
<tr><td style="padding:20px 28px;border-bottom:1px solid #e2e8f0;font-size:18px;font-weight:700;color:#1e3a8a">Tutorial.com</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 12px;font-size:20px;color:#0f172a">${escapeHtml(heading)}</h1>
<p style="margin:0;font-size:14px;line-height:22px">${escapeHtml(intro)}</p>${codeBlock}${buttonBlock}
<p style="margin:0;font-size:13px;line-height:20px;color:#64748b">${escapeHtml(outro)}</p>
</td></tr></table>
<p style="font-size:11px;color:#94a3b8;margin:16px 0 0">Tutorial.com · Final Year Project, Air University. This is an automatic message; replies are not read.</p>
</td></tr></table></body></html>`;
}

/** Builds the subject, plain-text body and HTML body. Never logs or returns anything but the message text. */
export function renderMessage(message, webOrigin) {
  if (message.kind === "verify") {
    const intro = "Use this code to verify your email address and finish creating your account. It expires in 15 minutes.";
    const outro = "If you did not create an account, you can ignore this email.";
    return {
      subject: "Your Tutorial.com verification code",
      text: `Your Tutorial.com verification code is ${message.code}.

It expires in 15 minutes. If you did not create an account, you can ignore this email.`,
      html: layout({ heading: "Verify your email", intro, code: message.code, outro }),
    };
  }
  if (message.kind === "reset") {
    const link = `${webOrigin}/reset-password?token=${encodeURIComponent(message.token)}`;
    return {
      subject: "Reset your Tutorial.com password",
      text: `Use this link to choose a new password (valid for 30 minutes, single use):

${link}

If you did not ask for this, you can ignore this email and your password stays the same.`,
      html: layout({ heading: "Reset your password", intro: "Use the button below to choose a new password. The link works once and expires in 30 minutes.", button: { href: link, label: "Choose a new password" }, outro: "If you did not ask for this, ignore this email and your password stays the same." }),
    };
  }
  if (message.kind === "email-change") {
    return {
      subject: "Confirm your new Tutorial.com email address",
      text: `Your code to confirm this email address for your Tutorial.com account is ${message.code}.

It expires in 15 minutes. If you did not ask to change your email, ignore this message.`,
      html: layout({ heading: "Confirm your new email", intro: "Enter this code in Tutorial.com to start using this address for your account. It expires in 15 minutes.", code: message.code, outro: "If you did not ask to change your email, ignore this message: nothing changes." }),
    };
  }
  if (message.kind === "password-change") {
    return {
      subject: "Your Tutorial.com password change code",
      text: `Your code to change your Tutorial.com password is ${message.code}.

It expires in 15 minutes. If you did not ask to change your password, someone may know it: change it at once or contact the administrator.`,
      html: layout({ heading: "Confirm your password change", intro: "Enter this code in Tutorial.com to set your new password. It expires in 15 minutes.", code: message.code, outro: "If you did not ask to change your password, someone may know it: change it at once or contact the administrator." }),
    };
  }
  if (message.kind === "email-changed") {
    const undo = `${webOrigin}/revert-email?token=${encodeURIComponent(message.token)}`;
    return {
      subject: "Your Tutorial.com email address was changed",
      text: `The email address for your Tutorial.com account was changed to ${message.newEmail}. All devices were signed out.

If you did not do this, use this link within 7 days to restore this address and get a password reset link:

${undo}`,
      html: layout({ heading: "Your email address was changed", intro: `Your Tutorial.com account now uses ${message.newEmail}. All your devices were signed out for safety.`, button: { href: undo, label: "This wasn't me: restore my email" }, outro: "The link works once, for 7 days. It puts this address back, signs everyone out and sends you a password reset link. If you made this change, ignore this email." }),
    };
  }
  if (message.kind === "notification") {
    // Only internal paths become links, so a notification can never point an email at another site.
    const link = typeof message.href === "string" && /^\/(?!\/)/.test(message.href) ? `${webOrigin}${message.href}` : webOrigin;
    const body = message.body ? `\n\n${message.body}` : "";
    return {
      subject: `Tutorial.com: ${message.title}`,
      text: `${message.title}${body}\n\nOpen Tutorial.com: ${link}\n\nYou can turn off email notifications in Settings > Notifications.`,
      html: layout({ heading: message.title, intro: message.body || "There is an update on your Tutorial.com account.", button: { href: link, label: "Open Tutorial.com" }, outro: "You can turn off email notifications in Settings > Notifications." }),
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
      const { subject, text, html } = renderMessage(message, config.WEB_ORIGIN);
      await transport.sendMail({ from: config.MAIL_FROM, to: message.to, subject, text, html });
    },
  };
}

/**
 * Email over HTTPS through a Google Apps Script web app (docs/email-relay/Code.gs) that sends from the owner's Gmail.
 * Free hosting blocks outgoing SMTP ports, but not HTTPS. The script checks the shared secret; the reply is `{ ok: true }`.
 * Apps Script answers a POST with a redirect to the result, which fetch follows.
 */
export function createRelayMailer(config, fetchImpl = fetch) {
  return {
    delivers: true,
    async send(message) {
      const { subject, text, html } = renderMessage(message, config.WEB_ORIGIN);
      const res = await fetchImpl(config.MAIL_RELAY_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: config.MAIL_RELAY_SECRET, to: message.to, subject, text, html }),
        redirect: "follow",
        signal: AbortSignal.timeout(20000),
      });
      const reply = await res.json().catch(() => null);
      // Only the relay's short status goes into the error, never the request (it carries the secret and the code).
      if (!res.ok || reply?.ok !== true) throw new Error(`Email relay refused the message (HTTP ${res.status}${reply?.error ? `, ${String(reply.error).slice(0, 60)}` : ""})`);
    },
  };
}

/** HTTPS relay first (works on free hosting), then SMTP, then the in-memory development mailer. */
export const createMailer = (config) => (config.MAIL_RELAY_URL ? createRelayMailer(config) : config.SMTP_HOST ? createSmtpMailer(config) : createDevMailer());
