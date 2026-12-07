import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';
import type { AddressInfo } from 'node:net';

let server: SMTPServer;
const received: any[] = [];

beforeAll(async () => {
  server = new SMTPServer({
    authOptional: true,
    disabledCommands: ['STARTTLS'],
    onAuth(auth, _s, cb) { cb(null, { user: auth.username }); },
    onData(stream, _s, cb) { simpleParser(stream).then(m => { received.push(m); cb(); }); },
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_PORT = String((server.server.address() as AddressInfo).port);
  process.env.SMTP_USER = 'user';
  process.env.SMTP_PASS = 'pass';
  process.env.MAIL_FROM = 'TrustNest <no-reply@test.local>';
  process.env.NODE_ENV = 'test';
});
afterAll(() => server.close());

describe('enquiry email delivery', () => {
  it('actually delivers an escaped enquiry email over SMTP', async () => {
    const { sendEnquiryEmail } = await import('../src/services/mail.service.js');
    const ok = await sendEnquiryEmail({
      sellerEmail: 'seller@example.com', listingTitle: '3 BHK <b>Flat</b>', buyerName: 'Asha', buyerPhone: '9999999999',
      buyerEmail: 'asha@example.com', message: '<script>alert(1)</script> Is it available?', channel: 'CHAT',
    });
    expect(ok).toBe(true);
    expect(received).toHaveLength(1);
    expect(received[0].to.text).toContain('seller@example.com');
    expect(received[0].replyTo.text).toContain('asha@example.com');
    expect(received[0].subject).toContain('New enquiry');
    expect(received[0].html).not.toContain('<script>');
  });
  it('returns false (does not throw) when the SMTP server is unreachable', async () => {
    const { config } = await import('../src/config/index.js');
    const prev = config.smtp.port;
    config.smtp.port = 1; // nothing listens here
    // transporter is cached, so build a fresh module instance
    const mod = await import('../src/services/mail.service.js?fresh=' + Date.now());
    const ok = await mod.sendEnquiryEmail({ sellerEmail: 'x@example.com', listingTitle: 't', buyerName: 'n', buyerPhone: '1', channel: 'CHAT' });
    config.smtp.port = prev;
    expect(ok).toBe(false);
  });
});
