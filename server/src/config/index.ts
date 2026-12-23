import dotenv from 'dotenv';
import path from 'path';

if (!process.env.VITEST) dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const jwtSecret = process.env.JWT_SECRET || (nodeEnv === 'production' ? '' : 'trustnest_local_development_secret_only');
if (nodeEnv === 'production' && (jwtSecret.length < 32 || jwtSecret === 'trustnest_super_secure_jwt_secret_key_2026_xyz!' || jwtSecret === 'trustnest_local_development_secret_only')) {
  throw new Error('JWT_SECRET must be your own random value of at least 32 characters in production (not an example value).');
}
const configuredCorsOrigins = process.env.CORS_ORIGIN;
if (nodeEnv === 'production' && !configuredCorsOrigins) {
  throw new Error('CORS_ORIGIN must list the allowed frontend origin(s) in production.');
}
if (nodeEnv !== 'test' && process.env.PAYMENT_PROVIDER === 'mock') {
  throw new Error('PAYMENT_PROVIDER=mock is not allowed in production.');
}
const databaseUrl = process.env.DATABASE_URL || '';
if (databaseUrl.startsWith('postgres') || process.env.DB_CLIENT === 'postgres') {
  throw new Error('PostgreSQL is not wired to application queries yet; remove DATABASE_URL / DB_CLIENT=postgres and use SQLite for this build.');
}

export const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv,
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigins: (configuredCorsOrigins || 'http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173,http://localhost:4000').split(',').map(origin => origin.trim()).filter(Boolean),
  databaseUrl,
  dbClient: 'sqlite',
  databasePath: path.resolve(process.cwd(), process.env.DATABASE_PATH || 'data/trustnest.db'),
  uploadDir: path.resolve(process.cwd(), process.env.UPLOAD_DIR || 'uploads'),
  googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || '',
  twilio: {
    key: process.env.TWILIO_API_KEY_SID || '',
    secret: process.env.TWILIO_API_KEY_SECRET || '',
    service: process.env.TWILIO_VERIFY_SERVICE_SID || '',
  },
  resendKey: process.env.RESEND_API_KEY || '',
  enquiryInbox: process.env.ENQUIRY_TO?.trim() || '',
  razorpay: { webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '', keyId: process.env.RAZORPAY_KEY_ID || '', keySecret: process.env.RAZORPAY_KEY_SECRET || '' },
  paymentProvider: (process.env.PAYMENT_PROVIDER || (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET ? 'razorpay' : nodeEnv === 'test' ? 'mock' : 'none')) as 'mock' | 'razorpay' | 'none',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || process.env.SMTP_USER || 'TrustNest <no-reply@trustnest.local>',
    adminCopy: process.env.ENQUIRY_ADMIN_EMAIL || '',
  },
  maxFileSizeMB: parseInt(process.env.MAX_FILE_SIZE_MB || '10', 10),
};
