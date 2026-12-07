import { describe, it, expect, beforeAll, vi } from 'vitest';
import request from 'supertest';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const SECRET = 'test_secret_123';
let app: any;
let token = '';

beforeAll(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trustnest-rzp-'));
  process.env.DATABASE_PATH = path.join(dir, 't.db');
  process.env.NODE_ENV = 'test';
  process.env.RAZORPAY_KEY_ID = 'rzp_test_abc';
  process.env.RAZORPAY_KEY_SECRET = SECRET;
  delete process.env.PAYMENT_PROVIDER;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: any) => {
    expect(url).toBe('https://api.razorpay.com/v1/orders');
    const body = JSON.parse(init.body);
    expect(body.currency).toBe('INR');
    expect(body.amount).toBe(899 * 100); // server decides the price, in paise
    return { ok: true, json: async () => ({ id: 'order_TEST123' }) } as any;
  }));
  const { runMigrations } = await import('../src/db/migrate.js');
  const { seedDatabase } = await import('../src/db/seed.js');
  runMigrations(); seedDatabase();
  app = (await import('../src/app.js')).app;
  const email = `rzp${Date.now()}@example.com`;
  await request(app).post('/api/v1/auth/register').send({ email, password: 'Str0ngPass!234', name: 'Pay Tester', phone: '9876543210' });
  token = (await request(app).post('/api/v1/auth/login').send({ email, password: 'Str0ngPass!234' })).body.data.token;
});

describe('Razorpay checkout', () => {
  it('creates an order for the server-side price and returns the public key', async () => {
    const r = await request(app).post('/api/v1/subscriptions/checkout').set('Authorization', `Bearer ${token}`).send({ planId: 'BUYER_MONTHLY', amountINR: 1 });
    expect(r.status).toBe(201);
    expect(r.body.data.provider).toBe('razorpay');
    expect(r.body.data.providerRef).toBe('order_TEST123');
    expect(r.body.data.razorpayKeyId).toBe('rzp_test_abc');
    expect(JSON.stringify(r.body)).not.toContain(SECRET);
  });
  it('rejects a forged signature and activates only on a valid one', async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const co = await request(app).post('/api/v1/subscriptions/checkout').set(auth).send({ planId: 'BUYER_MONTHLY' });
    const id = co.body.data.subscriptionId;
    const bad = await request(app).post('/api/v1/subscriptions/confirm').set(auth).send({ subscriptionId: id, razorpay_payment_id: 'pay_1', razorpay_signature: 'forged' });
    expect(bad.status).toBe(402);
    const none = await request(app).post('/api/v1/subscriptions/confirm').set(auth).send({ subscriptionId: id });
    expect(none.status).toBe(402);
    expect((await request(app).get('/api/v1/subscriptions/me').set(auth)).body.data.revealAllowance).toBe(3);
    const sig = crypto.createHmac('sha256', SECRET).update('order_TEST123|pay_1').digest('hex');
    const ok = await request(app).post('/api/v1/subscriptions/confirm').set(auth).send({ subscriptionId: id, razorpay_payment_id: 'pay_1', razorpay_signature: sig });
    expect(ok.body.data.status).toBe('ACTIVE');
    expect((await request(app).get('/api/v1/subscriptions/me').set(auth)).body.data.revealAllowance).toBe(100);
  });
});
