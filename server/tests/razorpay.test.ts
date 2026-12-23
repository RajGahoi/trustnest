import { describe, it, expect, beforeAll, vi } from 'vitest';
import request from 'supertest';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

let paymentStatus = 'captured';
let amount = 89900;
const postWebhook = (event='payment.captured', valid=true) => {
  const raw = JSON.stringify({event,payload:{payment:{entity:{id:'pay_1',order_id:'order_TEST123'}}}});
  const signature = crypto.createHmac('sha256', 'webhook_test').update(raw).digest('hex');
  return request(app).post('/api/v1/subscriptions/razorpay/webhook').set('Content-Type','application/json').set('x-razorpay-signature',valid ? signature : 'wrong').send(raw);
};
const SECRET = 'test_secret_123';
let app: any;
let token = '';

beforeAll(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trustnest-rzp-'));
  process.env.DATABASE_PATH = path.join(dir, 't.db');
  process.env.NODE_ENV = 'test';
  process.env.RAZORPAY_KEY_ID = 'rzp_test_abc';
  process.env.RAZORPAY_KEY_SECRET = SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = 'webhook_test';
  delete process.env.PAYMENT_PROVIDER;
  let orderCount=0;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: any) => {
    if (url.endsWith('/payments/pay_1')) return {ok:true,json:async()=>({id:'pay_1',order_id:'order_TEST123',amount,currency:'INR',captured:paymentStatus==='captured',status:paymentStatus})};
    expect(url).toBe('https://api.razorpay.com/v1/orders');
    const body = JSON.parse(init.body);
    expect(body.currency).toBe('INR');
    expect(body.amount).toBe(899 * 100); // server decides the price, in paise
    return { ok: true, json: async () => ({ id: ++orderCount===1 ? 'order_FIRST' : 'order_TEST123',amount:89900,currency:'INR' }) } as any;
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
    expect(r.body.data.providerRef).toBe('order_FIRST');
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
    expect((await request(app).get('/api/v1/subscriptions/me').set(auth)).body.data.revealAllowance).toBe(2);
    const sig = crypto.createHmac('sha256', SECRET).update('order_TEST123|pay_1').digest('hex');
    const confirm = () => request(app).post('/api/v1/subscriptions/confirm').set(auth).send({subscriptionId:id,razorpay_payment_id:'pay_1',razorpay_signature:sig});
    paymentStatus='authorized';
    expect((await confirm()).status).toBe(409);
    paymentStatus='captured';
    amount=1;
    expect((await confirm()).status).toBe(402);
    amount=89900;
    expect((await postWebhook('payment.captured',false)).status).toBe(401);
    expect((await postWebhook()).status).toBe(200);
    expect((await postWebhook('order.paid')).status).toBe(200);
    const ok = await request(app).post('/api/v1/subscriptions/confirm').set(auth).send({ subscriptionId: id, razorpay_payment_id: 'pay_1', razorpay_signature: sig });
    expect(ok.body.data.status).toBe('ACTIVE');
    const active = (await request(app).get('/api/v1/subscriptions/me').set(auth)).body.data.active;
    expect(active).toHaveLength(1);
    expect(active[0].expiresAt).toBe(ok.body.data.expiresAt);
    expect((await request(app).get('/api/v1/subscriptions/me').set(auth)).body.data.revealAllowance).toBe(100);
  });
  it('removes access after a verified full refund',async()=>{
    paymentStatus='refunded';
    expect((await postWebhook('refund.processed')).status).toBe(200);
    const mine=await request(app).get('/api/v1/subscriptions/me').set('Authorization','Bearer '+token);
    expect(mine.body.data.revealAllowance).toBe(2);
  });
});
