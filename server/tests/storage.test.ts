import { expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { checkExistingDatabase } from '../src/db/connection.js';
import { DDL_SCHEMA } from '../src/db/schema.js';

it('does not create a replacement SQLite file when persistent storage disappears', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'trustnest-missing-')), 'missing.db');
  expect(() => checkExistingDatabase(file)).toThrow(/missing/);
  expect(existsSync(file)).toBe(false);
});

it('rejects an uninitialized volume and checks existing data without modifying it', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'trustnest-existing-')), 'site.db');
  const db = new DatabaseSync(file);
  db.exec(DDL_SCHEMA);
  expect(() => checkExistingDatabase(file)).toThrow(/initialized/);
  db.exec("INSERT INTO categories(id,slug,name,icon,description,image,attributes_json,created_at) VALUES('1','property','Property','','','','[]',CURRENT_TIMESTAMP)");
  db.close();
  const bytes = readFileSync(file);
  expect(() => checkExistingDatabase(file)).not.toThrow();
  expect(readFileSync(file)).toEqual(bytes);
});
