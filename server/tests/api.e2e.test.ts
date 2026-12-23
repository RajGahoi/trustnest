import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

let app: any;
let listingId = '';
let token = '';
const email = `buyer${Date.now()}@example.com`;

beforeAll(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trustnest-'));
  process.env.DATABASE_PATH = path.join(dir, 't.db');
  process.env.NODE_ENV = 'test';
  process.env.PAYMENT_PROVIDER = 'mock';
  const { runMigrations } = await import('./../src/db/migrate.js');
  const { seedDatabase } = await import('./../src/db/seed.js');
  runMigrations();
  seedDatabase();
  app = (await import('./../src/app.js')).app;
  const { getDatabase } = await import('./../src/db/connection.js');
  const row = getDatabase().prepare("SELECT id FROM listings WHERE status = 'PUBLISHED' LIMIT 4").all() as any[];
  listingId = row.map(r => r.id).join(',');
});

describe('account flow', () => {
  it('rejects weak/invalid registration', async () => {
    const r = await request(app).post('/api/v1/auth/register').send({ email: 'bad', password: '1', name: 'x', phone: '1' });
    expect(r.status).toBeGreaterThanOrEqual(400);
  });
  it('registers, logs in, reads profile, logs out', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({ email, password: 'Str0ngPass!234', name: 'Test Buyer', phone: '9876543210' });
    expect(reg.status).toBe(201);
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: 'Str0ngPass!234' });
    expect(login.status).toBe(200);
    token = login.body.data.token;
    const me = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(JSON.stringify(me.body)).not.toContain('password_hash');
    const bad = await request(app).post('/api/v1/auth/login').send({ email, password: 'wrong-password' });
    expect(bad.status).toBe(401);
  });
  it('accepts the registered phone and password and rejects a wrong password', async () => {
    const login = (password: string) => request(app).post('/api/v1/auth/login').send({ email: '+91 98765 43210', password });
    expect((await login('wrong')).status).toBe(401);
    expect((await login('Str0ngPass!234')).body.data.user.email).toBe(email);
  });
  it('blocks contact reveal when logged out', async () => {
    const r = await request(app).post(`/api/v1/listings/${listingId.split(',')[0]}/contact`);
    expect(r.status).toBe(401);
  });
});

describe('sessions', () => {
  it('lists this device, revokes another session, and logout really kills the token', async () => {
    const second = await request(app).post('/api/v1/auth/login').set('User-Agent', 'Mozilla/5.0 (Android) Chrome/120').send({ email, password: 'Str0ngPass!234' });
    const token2 = second.body.data.token;
    const list = await request(app).get('/api/v1/auth/sessions').set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(200);
    const others = list.body.data.filter((x: any) => !x.current);
    expect(list.body.data.some((x: any) => x.current)).toBe(true);
    expect(others.length).toBeGreaterThan(0);
    await request(app).post(`/api/v1/auth/sessions/${others[0].id}/revoke`).set('Authorization', `Bearer ${token}`);
    const after = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token2}`);
    expect(after.status).toBe(401);
    const third = await request(app).post('/api/v1/auth/login').send({ email, password: 'Str0ngPass!234' });
    const token3 = third.body.data.token;
    await request(app).post('/api/v1/auth/logout').set('Authorization', `Bearer ${token3}`);
    const dead = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token3}`);
    expect(dead.status).toBe(401);
    const still = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);
    expect(still.status).toBe(200);
  });
});

describe('free trial limit + subscription', () => {
  it('allows 2 free reveals, is idempotent per listing, then returns 402', async () => {
    const ids = listingId.split(',');
    const auth = { Authorization: `Bearer ${token}` };
    for (const id of ids.slice(0, 2)) {
      const r = await request(app).post(`/api/v1/listings/${id}/contact`).set(auth);
      expect(r.status).toBe(200);
    }
    const again = await request(app).post(`/api/v1/listings/${ids[0]}/contact`).set(auth);
    expect(again.status).toBe(200); // same listing: does not use allowance
    const third = await request(app).post(`/api/v1/listings/${ids[2]}/contact`).set(auth);
    expect(third.status).toBe(402);
  });
  it('upgrades via checkout + confirm and lifts the limit', async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const co = await request(app).post('/api/v1/subscriptions/checkout').set(auth).send({ planId: 'BUYER_MONTHLY' });
    expect(co.status).toBe(201);
    expect(co.body.data.requiresPayment).toBe(true);
    const cf = await request(app).post('/api/v1/subscriptions/confirm').set(auth).send({ subscriptionId: co.body.data.subscriptionId });
    expect(cf.body.data.status).toBe('ACTIVE');
    const mine = await request(app).get('/api/v1/subscriptions/me').set(auth);
    expect(mine.body.data.revealAllowance).toBe(100);
    const ids = listingId.split(',');
    const third = await request(app).post(`/api/v1/listings/${ids[3]}/contact`).set(auth);
    expect(third.status).toBe(200);
  });
  it('rejects unknown plans and client-chosen prices', async () => {
    const r = await request(app).post('/api/v1/subscriptions/checkout').set({ Authorization: `Bearer ${token}` }).send({ planId: 'HACK', priceINR: 0 });
    expect(r.status).toBe(400);
  });
});

describe('enquiry', () => {
  it('stores an enquiry even when SMTP is not configured', async () => {
    const r = await request(app).post('/api/v1/leads').send({ listingId: listingId.split(',')[0], buyerName: 'Asha', buyerPhone: '9999999999', message: 'Is it available?' });
    expect(r.status).toBe(201);
  });
});

describe('verification badges', () => {
  it('shows no badges until an admin approves with evidence, and logs the decision', async () => {
    const { getDatabase } = await import('./../src/db/connection.js');
    const db = getDatabase();
    const id = listingId.split(',')[0];
    db.prepare("UPDATE listings SET attributes_json = json_set(attributes_json, '$.reraId', 'UPRERAPRJ12345') WHERE id = ?").run(id);
    const bcrypt = (await import('bcryptjs')).default;
    const adminEmail = `admin${Date.now()}@example.com`;
    db.prepare("INSERT INTO users (id, email, password_hash, name, phone, role, verified_status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)")
      .run(`usr-admin-${Date.now()}`, adminEmail, bcrypt.hashSync('Adm1nPass!234', 8), 'Admin Tester', '9000000000', 'ADMIN', 'VERIFIED', new Date().toISOString(), new Date().toISOString());
    const adminToken = (await request(app).post('/api/v1/auth/login').send({ email: adminEmail, password: 'Adm1nPass!234' })).body.data.token;
    const admin = { Authorization: `Bearer ${adminToken}` };

    const before = await request(app).get(`/api/v1/listings/${id}`);
    expect(before.body.data.badges).toEqual({ rera: false, owner: false, zeroBrokerage: false });

    const forbidden = await request(app).post('/api/v1/admin/badges/decide').set({ Authorization: `Bearer ${token}` }).send({ listingId: id, badge: 'RERA', status: 'APPROVED', evidenceNote: 'trying to self-approve' });
    expect(forbidden.status).toBe(403);
    const noNote = await request(app).post('/api/v1/admin/badges/decide').set(admin).send({ listingId: id, badge: 'RERA', status: 'APPROVED', evidenceNote: 'ok' });
    expect(noNote.status).toBe(400);
    const ok = await request(app).post('/api/v1/admin/badges/decide').set(admin).send({ listingId: id, badge: 'RERA', status: 'APPROVED', evidenceNote: 'Number matches project on UP RERA website' });
    expect(ok.status).toBe(200);

    const after = await request(app).get(`/api/v1/listings/${id}`);
    expect(after.body.data.badges.rera).toBe(true);
    const logs = await request(app).get('/api/v1/admin/audit-logs').set(admin);
    expect(JSON.stringify(logs.body)).toContain('BADGE_APPROVED');

    await request(app).post('/api/v1/admin/badges/decide').set(admin).send({ listingId: id, badge: 'RERA', status: 'REVOKED', evidenceNote: 'Registration lapsed per RERA site' });
    const revoked = await request(app).get(`/api/v1/listings/${id}`);
    expect(revoked.body.data.badges.rera).toBe(false);
  });
});

describe('admin user management', () => {
  it('lets only admins change roles, blocks self-change, and signs the target out', async () => {
    const { getDatabase } = await import('./../src/db/connection.js');
    const db = getDatabase();
    const bcrypt = (await import('bcryptjs')).default;
    const mk = (suffix: string, role: string) => {
      const mail = `${suffix}${Date.now()}@example.com`;
      const id = `usr-${suffix}-${Date.now()}`;
      db.prepare("INSERT INTO users (id, email, password_hash, name, phone, role, verified_status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)")
        .run(id, mail, bcrypt.hashSync('Adm1nPass!234', 8), suffix, '9000000001', role, 'VERIFIED', new Date().toISOString(), new Date().toISOString());
      return { id, mail };
    };
    const login = async (mail: string) => (await request(app).post('/api/v1/auth/login').send({ email: mail, password: 'Adm1nPass!234' })).body.data.token;
    const admin = mk('roleadmin', 'ADMIN'); const mod = mk('rolemod', 'MODERATOR'); const target = mk('roletarget', 'USER');
    const aTok = await login(admin.mail); const mTok = await login(mod.mail); const tTok = await login(target.mail);

    expect((await request(app).get('/api/v1/admin/users').set({ Authorization: `Bearer ${mTok}` })).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/users').set({ Authorization: `Bearer ${aTok}` })).status).toBe(200);
    const self = await request(app).post('/api/v1/admin/users/role').set({ Authorization: `Bearer ${aTok}` }).send({ userId: admin.id, role: 'USER' });
    expect(self.status).toBe(400);
    const bad = await request(app).post('/api/v1/admin/users/role').set({ Authorization: `Bearer ${aTok}` }).send({ userId: target.id, role: 'SUPER_ADMIN' });
    expect(bad.status).toBe(400);
    const ok = await request(app).post('/api/v1/admin/users/role').set({ Authorization: `Bearer ${aTok}` }).send({ userId: target.id, role: 'MODERATOR' });
    expect(ok.status).toBe(200);
    expect((await request(app).get('/api/v1/auth/me').set({ Authorization: `Bearer ${tTok}` })).status).toBe(401);
    const row = db.prepare('SELECT role FROM users WHERE id = ?').get(target.id) as any;
    expect(row.role).toBe('MODERATOR');
  });
});

describe('CMS pages', () => {
  it('lets staff publish a page, hides drafts publicly, rejects bad input and non-staff', async () => {
    const { getDatabase } = await import('./../src/db/connection.js');
    const db = getDatabase();
    const bcrypt = (await import('bcryptjs')).default;
    const mail = `cms${Date.now()}@example.com`;
    db.prepare("INSERT INTO users (id, email, password_hash, name, phone, role, verified_status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)")
      .run(`usr-cms-${Date.now()}`, mail, bcrypt.hashSync('Adm1nPass!234', 8), 'Editor', '9000000002', 'MODERATOR', 'VERIFIED', new Date().toISOString(), new Date().toISOString());
    const tok = (await request(app).post('/api/v1/auth/login').send({ email: mail, password: 'Adm1nPass!234' })).body.data.token;
    const staff = { Authorization: `Bearer ${tok}` };
    expect((await request(app).put('/api/v1/admin/pages/about-us').set({ Authorization: `Bearer ${token}` }).send({ title: 'x', body: 'y' })).status).toBe(403);
    expect((await request(app).put('/api/v1/admin/pages/Bad Slug!').set(staff).send({ title: 'x', body: 'y' })).status).toBe(400);
    expect((await request(app).put('/api/v1/admin/pages/about-us').set(staff).send({ title: 'About us', body: '## Hi\n\nWelcome <script>alert(1)</script>', published: false })).status).toBe(200);
    expect((await request(app).get('/api/v1/pages/about-us')).status).toBe(404); // draft
    await request(app).put('/api/v1/admin/pages/about-us').set(staff).send({ title: 'About us', body: '## Hi\n\nWelcome', published: true });
    const pub = await request(app).get('/api/v1/pages/about-us');
    expect(pub.status).toBe(200);
    expect(pub.body.data.title).toBe('About us');
  });
});
