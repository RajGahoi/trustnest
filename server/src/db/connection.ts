import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config/index.js';

let dbInstance: DatabaseSync | null = null;

/** A missing or empty volume must never silently become a new production site. */
export function checkExistingDatabase(filename: string) {
  if (!fs.existsSync(filename)) throw new Error('Expected TrustNest database is missing. Check the storage mount and restore the backup before starting.');
  const existing = new DatabaseSync(filename, { readOnly: true });
  try {
    const tables = existing.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name);
    if (!['users', 'categories', 'listings', 'leads', 'subscriptions'].every(name => tables.includes(name))
      || !existing.prepare('SELECT 1 FROM categories LIMIT 1').get()) {
      throw new Error('Expected an initialized TrustNest database. Check the storage mount and backup.');
    }
  } finally {
    existing.close();
  }
}

export function getDatabase(): DatabaseSync {
  if (!dbInstance) {
    if (config.nodeEnv === 'production' && process.env.PERSISTENT_STORAGE_CONFIRMED === 'true') {
      checkExistingDatabase(config.databasePath);
    }
    const dbDir = path.dirname(config.databasePath);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }

    dbInstance = new DatabaseSync(config.databasePath);
    // Enforce foreign key constraints for every connection.
    dbInstance.exec('PRAGMA foreign_keys = ON;');
  }
  return dbInstance;
}

export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

export function getDatabaseInfo(): { client: 'sqlite' | 'postgres'; target: string; connected: boolean } {
  return {
    client: config.dbClient as 'sqlite' | 'postgres',
    target: config.dbClient === 'postgres' ? 'PostgreSQL Pool' : config.databasePath,
    connected: config.dbClient === 'sqlite' ? dbInstance !== null : true,
  };
}
