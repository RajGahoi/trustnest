import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const jwtSecret = process.env.JWT_SECRET || (nodeEnv === 'production' ? '' : 'trustnest_local_development_secret_only');
if (nodeEnv === 'production' && jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be configured with at least 32 characters in production.');
}
const configuredCorsOrigins = process.env.CORS_ORIGIN;
if (nodeEnv === 'production' && !configuredCorsOrigins) {
  throw new Error('CORS_ORIGIN must list the allowed frontend origin(s) in production.');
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
  maxFileSizeMB: parseInt(process.env.MAX_FILE_SIZE_MB || '10', 10),
};
