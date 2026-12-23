import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Some suites seed data at import time. Never let them inherit a real database
// or credentials, even when vitest is invoked directly from a configured server.
const directory = mkdtempSync(join(tmpdir(), 'trustnest-suite-'));
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_PATH: join(directory, 'test.sqlite'),
  UPLOAD_DIR: join(directory, 'uploads'),
  DB_CLIENT: 'sqlite',
  DATABASE_URL: '',
  JWT_SECRET: 'local-only-vitest-signing-key',
  TEST_SEED_PASSWORD: 'TrustNest@2026',
  GOOGLE_CLIENT_ID: '',
  TWILIO_API_KEY_SID: '', TWILIO_API_KEY_SECRET: '', TWILIO_VERIFY_SERVICE_SID: '',
  SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '', RESEND_API_KEY: '', MAIL_FROM: '',
  ENQUIRY_TO: '', ENQUIRY_ADMIN_EMAIL: '',
  RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '', RAZORPAY_WEBHOOK_SECRET: '',
  PAYMENT_PROVIDER: '', ENABLE_LIVE_PAYMENTS: 'false', PERSISTENT_STORAGE_CONFIRMED: 'false',
});
