import { createHmac } from 'node:crypto';
import request from 'supertest';
import { expect, it, vi } from 'vitest';

// Exercise the complete buyer journey locally. Only outbound provider calls are simulated.
it('keeps the ₹299 weekly pass and contact allowance tied to a verified phone account', async () => {
  const phone = '+919123456789';
  const secret = 'local-test-payment-secret';
  Object.assign(process.env, {
    TWILIO_API_KEY_SID: 'test-key', TWILIO_API_KEY_SECRET: 'test-password', TWILIO_VERIFY_SERVICE_SID: 'VAtest',
    PAYMENT_PROVIDER: 'razorpay', RAZORPAY_KEY_ID: 'rzp_test_weekly', RAZORPAY_KEY_SECRET: secret,
    RAZORPAY_WEBHOOK_SECRET: 'local-test-hook-secret',
  });
  let orders = 0;
  const order = { id: 'order_Weekly', currency: 'INR', amount: 29900 };
  const payment = { id: 'pay_Weekly', order_id: order.id, currency: 'INR', amount: 29900, captured: true, status: 'captured' };
  vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
    const fields = options.body as URLSearchParams;
    switch (url) {
      case 'https://verify.twilio.com/v2/Services/VAtest/Verifications':
        expect(fields.get('To')).toBe(phone);
        expect(fields.get('Channel')).toBe('sms');
        return Response.json({ sid: 'VEweekly', to: phone, status: 'pending' }, { status: 201 });
      case 'https://verify.twilio.com/v2/Services/VAtest/VerificationCheck':
        expect(fields.get('VerificationSid')).toBe('VEweekly');
        return Response.json({ sid: 'VEweekly', to: phone, status: fields.get('Code') === '123456' ? 'approved' : 'pending' });
      case 'https://api.razorpay.com/v1/orders':
        ++orders;
        expect(JSON.parse(String(options.body))).toMatchObject({ amount: order.amount, currency: 'INR' });
        return Response.json(order);
      case 'https://api.razorpay.com/v1/payments/pay_Weekly':
        expect(options.method).toBe('GET');
        return Response.json(payment);
      default: throw new Error('Unexpected outbound request');
    }
  });
  const { getDatabase, closeDatabase } = await import('../src/db/connection.js');
  try {
    const { seedDatabase } = await import('../src/db/seed.js');
    seedDatabase();
    const db = getDatabase();
    const { app } = await import('../src/app.js');
    const client = request(app);
    const sent = await client.post('/api/v1/auth/otp/start').send({ phone }).expect(200);
    const verify = (code: string) => client.post('/api/v1/auth/otp/verify').send({ code, challengeId: sent.body.data.challengeId });
    await verify('000000').expect(401);
    const login = await verify('123456').expect(200);
    await verify('123456').expect(401);
    const auth = { Authorization: 'Bearer ' + login.body.data.token };
    const profile = await client.get('/api/v1/auth/me').set(auth).expect(200);
    expect(profile.body.data.phone).toBe(phone);
    const ids = db.prepare("SELECT id FROM listings WHERE status='PUBLISHED' LIMIT 3").all();
    expect(ids).toHaveLength(3);
    const reveal = (index: number) => client.post('/api/v1/listings/' + ids[index].id + '/contact').set(auth);
    await reveal(0).expect(200);
    await reveal(0).expect(200);
    await reveal(1).expect(200);
    await reveal(2).expect(402);
    const checkout = () => client.post('/api/v1/subscriptions/checkout').set(auth).send({ planId: 'BUYER_WEEKLY', amountINR: 1 });
    const pending = (await checkout().expect(201)).body.data;
    expect(pending).toMatchObject({ status: 'PENDING', amountINR: 299, providerRef: order.id, provider: 'razorpay' });
    await reveal(2).expect(402);
    const confirm = () => client.post('/api/v1/subscriptions/confirm').set(auth).send({
      subscriptionId: pending.subscriptionId, razorpay_payment_id: payment.id,
      razorpay_signature: createHmac('sha256', secret).update(order.id + '|' + payment.id).digest('hex'),
    });
    const receipt = (await confirm().expect(200)).body.data;
    expect(receipt.status).toBe('ACTIVE');
    expect((await confirm().expect(200)).body.data.expiresAt).toBe(receipt.expiresAt);
    expect((await checkout().expect(201)).body.data.requiresPayment).toBe(false);
    expect(orders).toBe(1);
    const mine = (await client.get('/api/v1/subscriptions/me').set(auth).expect(200)).body.data;
    expect(mine.active).toHaveLength(1);
    expect(mine.active[0].planId).toBe('BUYER_WEEKLY');
    expect(mine.revealAllowance).toBe(25);
    expect(Date.parse(mine.active[0].expiresAt) - Date.parse(mine.active[0].activatedAt)).toBe(7 * 86400000);
    expect(db.prepare('SELECT COUNT(*) AS n FROM razorpay_receipts').get()?.n).toBe(1);
    await reveal(2).expect(200);
    await client.post('/api/v1/auth/logout').set(auth).expect(200);
    await client.get('/api/v1/auth/me').set(auth).expect(401);
  } finally {
    vi.unstubAllGlobals();
    closeDatabase();
  }
});
