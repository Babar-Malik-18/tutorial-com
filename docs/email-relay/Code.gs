/**
 * Tutorial.com email relay (D12). A Google Apps Script web app that sends the platform's emails from your own Gmail.
 * The API on Render calls it over HTTPS, because Render's free plan blocks outgoing SMTP.
 *
 * Setup: see docs/email-relay/README.md. The secret is kept in Script Properties (key RELAY_SECRET), never in this file.
 * Consumer Gmail sends to about 100 recipients a day through Apps Script.
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function doPost(e) {
  try {
    const secret = PropertiesService.getScriptProperties().getProperty("RELAY_SECRET");
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (!secret || secret.length < 24 || body.secret !== secret) return reply({ ok: false, error: "forbidden" });
    if (typeof body.to !== "string" || !EMAIL.test(body.to) || body.to.length > 254) return reply({ ok: false, error: "bad recipient" });
    if (MailApp.getRemainingDailyQuota() < 1) return reply({ ok: false, error: "daily quota reached" });
    MailApp.sendEmail({
      to: body.to,
      subject: String(body.subject || "Tutorial.com").slice(0, 200),
      body: String(body.text || "").slice(0, 20000),
      htmlBody: String(body.html || "").slice(0, 100000),
      name: "Tutorial.com",
    });
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: "send failed" });
  }
}

/** Opening the web app URL in a browser shows only this, so the address reveals nothing. */
function doGet() {
  return reply({ ok: true, service: "Tutorial.com email relay" });
}

function reply(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

/** Run once from the editor (Run > authorizeOnce) to grant the "send email as you" permission, then delete the test email. */
function authorizeOnce() {
  MailApp.sendEmail(Session.getActiveUser().getEmail(), "Tutorial.com relay authorised", "The email relay can now send messages.");
}
