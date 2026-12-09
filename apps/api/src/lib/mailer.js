/**
 * Email delivery is NOT configured (decision D12 is a later phase), so nothing is sent. The dev mailer
 * keeps the last messages in memory so tests and the demo can read them. Replace it with an SMTP
 * implementation of the same `send(message)` interface once an email service is approved.
 */
export function createDevMailer() {
  const outbox = [];
  return {
    outbox,
    async send(message) {
      outbox.unshift({ ...message, sentAt: new Date().toISOString() });
      outbox.length = Math.min(outbox.length, 50);
    },
  };
}
