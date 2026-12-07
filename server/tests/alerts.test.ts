import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

let server: SMTPServer;
const received: any[] = [];
let app: any;
let token = '';
let city = '';
let categorySlug = '';

beforeAll(async () => {
  server = new SMTPServer({
    authOptional: true, disabledCommands: ['STARTTLS'],
    onAuth(a, _s, cb) { cb(null, { user: a.username }); },
    onData(stream, _s, cb) { simpleParser(stream).then(m => { received.push(m); cb(); }); },
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trustnest-alert-'));
  process.env.DATABASE_PATH = path.join(dir, 't.db');
  process.env.NODE_ENV = 'test';
  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_PORT = String((server.server.address() as AddressInfo).port);
  process.env.SMTP_USER = 'u'; process.env.SMTP_PASS = 'p';
  const { runMigrations } = await import('../src/db/migrate.js');
  const { seedDatabase } = await import('../src/db/seed.js');
  runMigrations(); seedDatabase();
  app = (await import('../src/app.js')).app;
  const email = `alert${Date.now()}@example.com`;
  await request(app).post('/api/v1/auth/register').send({ email, password: 'Str0ngPass!234', name: 'Alert Tester', phone: '9876543210' });
  token = (await request(app).post('/api/v1/auth/login').send({ email, password: 'Str0ngPass!234' })).body.data.token;
  const { getDatabase } = await import('../src/db/connection.js');
  const row = getDatabase().prepare("SELECT city, category_slug FROM listings WHERE status = 'PUBLISHED' LIMIT 1").get() as any;
  city = row.city; categorySlug = row.category_slug;
});
afterAll(() => server.close());

describe('saved-search alerts', () => {
  it('validates, limits and scopes saved searches to the user', async () => {
    const auth = { Authorization: `Bearer ${token}` };
    expect((await request(app).get('/api/v1/saved-searches')).status).toBe(401);
    expect((await request(app).post('/api/v1/saved-searches').set(auth).send({ name: 'x', filters: {} })).status).toBe(400);
    const ok = await request(app).post('/api/v1/saved-searches').set(auth).send({ name: `${city} homes`, filters: { city, categorySlug } });
    expect(ok.status).toBe(201);
    expect((await request(app).get('/api/v1/saved-searches').set(auth)).body.data).toHaveLength(1);
  });

  it('emails one digest for a new matching listing, then nothing until another appears', async () => {
    const { SavedSearchService } = await import('../src/services/savedSearch.service.js');
    const { getDatabase } = await import('../src/db/connection.js');
    const db = getDatabase();
    const before = await SavedSearchService.runAlerts();
    expect(before.emailed).toBe(0); // nothing new since the search was saved
    await new Promise(r => setTimeout(r, 30));
    const src = db.prepare("SELECT id FROM listings WHERE city = ? AND category_slug = ? LIMIT 1").get(city, categorySlug) as any;
    db.exec(`CREATE TEMP TABLE t AS SELECT * FROM listings WHERE id = '${src.id}'`);
    db.exec(`UPDATE t SET id = 'new-alert-1', slug = 'new-alert-1-slug', title = 'Fresh <b>Alert</b> Listing', created_at = '${new Date().toISOString()}'`);
    db.exec('INSERT INTO listings SELECT * FROM t; DROP TABLE t;');
    await new Promise(r => setTimeout(r, 30));
    const first = await SavedSearchService.runAlerts();
    expect(first.emailed).toBe(1);
    expect(received).toHaveLength(1);
    expect(received[0].subject).toContain('1 new property');
    expect(received[0].html).toContain('Fresh &lt;b&gt;Alert&lt;/b&gt; Listing');
    const second = await SavedSearchService.runAlerts();
    expect(second.emailed).toBe(0);
    expect(received).toHaveLength(1);
  });
});
