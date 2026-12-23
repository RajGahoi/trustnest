import { getDatabase } from '../db/connection.js';
import { AppError } from '../middlewares/error.js';
import { config } from '../config/index.js';
import crypto from 'node:crypto';

/** Authoritative plan catalog: the client never decides price or limits. Keep in sync with src/domain/monetization/plans.ts */
export const PLANS: Record<string, { name: string; priceINR: number; durationDays: number; revealsLimit: number }> = {
  BUYER_FREE: { name: 'Free Buyer Allowance', priceINR: 0, durationDays: 365, revealsLimit: 2 },
  BUYER_WEEKLY: { name: 'Weekly Active Buyer Pass', priceINR: 299, durationDays: 7, revealsLimit: 25 },
  BUYER_MONTHLY: { name: 'Monthly Property Hunter Pro', priceINR: 899, durationDays: 30, revealsLimit: 100 },
  BUYER_PREMIUM: { name: 'Annual Elite VIP Pass', priceINR: 2999, durationDays: 365, revealsLimit: 9999 },
  SELLER_FREE: { name: 'Free Single Listing', priceINR: 0, durationDays: 30, revealsLimit: 0 },
  SELLER_FEATURED: { name: 'Featured Trust Boost', priceINR: 499, durationDays: 14, revealsLimit: 0 },
  SELLER_PREMIUM: { name: '30-Day Premium Showcase', priceINR: 1499, durationDays: 30, revealsLimit: 0 },
  SELLER_BUILDER: { name: 'Builder & Broker Multi-Pack', priceINR: 4999, durationDays: 90, revealsLimit: 0 },
};

/** Razorpay signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyRazorpaySignature(orderId: string, paymentId: string, signature: string, secret = config.razorpay.keySecret): boolean {
  const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function razorpayEnabled() {
  const keys = config.razorpay;
  if (config.paymentProvider !== 'razorpay' || !keys.keyId || !keys.keySecret || !keys.webhookSecret) return false;
  if (keys.keyId.startsWith('rzp_test_')) return true;
  return keys.keyId.startsWith('rzp_live_') && process.env.ENABLE_LIVE_PAYMENTS === 'true'
    && process.env.SEED_DEMO_DATA !== 'true' && process.env.PERSISTENT_STORAGE_CONFIRMED === 'true';
}

async function gateway(path:string,body?:object) {
  const auth = Buffer.from(`${config.razorpay.keyId}:${config.razorpay.keySecret}`).toString('base64');
  const res = await fetch('https://api.razorpay.com/v1/'+path, {
    method:body?'POST':'GET', signal:AbortSignal.timeout(12000),redirect:'error',
    headers: { 'Content-Type': 'application/json', Authorization: `Basic ${auth}` },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(()=>null);
  if (!res?.ok) throw new AppError('Payment status unavailable. Check your account before retrying.',502,'PAYMENT_PROVIDER_ERROR');
  return await res.json() as {id:string;amount:number;currency:string;order_id?:string;status:string;captured?:boolean;amount_refunded?:number};
}

async function createRazorpayOrder(amountINR: number, receipt: string): Promise<string> {
  const order = await gateway('orders',{ amount:amountINR * 100,currency:'INR',receipt });
  if (!/^order_[a-zA-Z0-9]+$/.test(order.id) || order.currency!=='INR' || order.amount!==amountINR*100)
    throw new AppError('Invalid payment order.',502,'PAYMENT_PROVIDER_ERROR');
  return order.id;
}

const FREE_REVEALS = PLANS.BUYER_FREE.revealsLimit;

export class SubscriptionService {
  /** Monthly contact-reveal allowance for this user (best active paid plan, else free tier). */
  public static revealAllowance(userId: string): number {
    const row = getDatabase().prepare(
      "SELECT MAX(reveals_limit) AS m FROM subscriptions WHERE user_id = ? AND status = 'ACTIVE' AND plan_id LIKE 'BUYER_%' AND amount_inr > 0 AND expires_at > ?"
    ).get(userId, new Date().toISOString()) as { m: number | null };
    return Math.max(FREE_REVEALS, Number(row?.m || 0));
  }

  public static getMine(userId: string) {
    const db = getDatabase();
    const active = db.prepare(
      "SELECT id, plan_id AS planId, reveals_limit AS revealsLimit, activated_at AS activatedAt, expires_at AS expiresAt FROM subscriptions WHERE user_id = ? AND status = 'ACTIVE' AND expires_at > ? ORDER BY expires_at DESC"
    ).all(userId, new Date().toISOString());
    return { active, revealAllowance: this.revealAllowance(userId), paymentsEnabled: razorpayEnabled() || config.paymentProvider==='mock' };
  }

  /** Step 1: create a pending subscription (a payment intent). Free plans activate immediately. */
  public static async checkout(userId: string, planId: string) {
    const plan = Object.hasOwn(PLANS,planId) && PLANS[planId];
    if (!plan) throw new AppError('Unknown plan.', 400, 'UNKNOWN_PLAN');
    const db = getDatabase();
    const now = new Date();
    const id = 'sub-' + crypto.randomUUID();

    const active = db.prepare("SELECT id, expires_at FROM subscriptions WHERE user_id=? AND plan_id=? AND status='ACTIVE' AND expires_at>?").get(userId,planId,now.toISOString());
    if (active) return { subscriptionId: active.id, status:'ACTIVE', requiresPayment:false };
    if (plan.priceINR === 0) {
      const exp = new Date(now.getTime() + plan.durationDays * 864e5).toISOString();
      db.prepare("INSERT INTO subscriptions (id, user_id, plan_id, status, amount_inr, provider, reveals_limit, created_at, activated_at, expires_at) VALUES (?,?,?,?,?,?,?,?,?,?)")
        .run(id, userId, planId, 'ACTIVE', 0, 'free', plan.revealsLimit, now.toISOString(), now.toISOString(), exp);
      return { subscriptionId: id, status: 'ACTIVE', requiresPayment: false };
    }
    if (!razorpayEnabled() && config.paymentProvider !== 'mock') {
      throw new AppError('Online payments are not enabled on this server yet. No payment was taken.', 503, 'PAYMENTS_DISABLED');
    }
    if (planId.startsWith('SELLER_') && !db.prepare("SELECT 1 FROM listings WHERE seller_id=? AND status='PUBLISHED'").get(userId)) {
      throw new AppError('Publish a property before buying a featured listing.',409,'NO_PUBLISHED_LISTING');
    }
    let providerRef = `mock_pay_${id}`;
    if (config.paymentProvider === 'razorpay') {
      providerRef = await createRazorpayOrder(plan.priceINR, id);
    }
    db.prepare("INSERT INTO subscriptions (id, user_id, plan_id, status, amount_inr, provider, provider_ref, reveals_limit, created_at) VALUES (?,?,?,?,?,?,?,?,?)")
      .run(id, userId, planId, 'PENDING', plan.priceINR, config.paymentProvider, providerRef, plan.revealsLimit, now.toISOString());
    return {
      subscriptionId: id, status: 'PENDING', requiresPayment: true, amountINR: plan.priceINR, provider: config.paymentProvider, providerRef,
      ...(config.paymentProvider === 'razorpay' ? { razorpayKeyId: config.razorpay.keyId, planName: plan.name } : {}),
    };
  }

  public static async confirm(userId: string, subscriptionId: string, payment?: { razorpay_payment_id?: string; razorpay_signature?: string }) {
    const db = getDatabase();
    const sub = db.prepare('SELECT * FROM subscriptions WHERE id = ? AND user_id = ?').get(subscriptionId, userId) as any;
    if (!sub) throw new AppError('Subscription not found.', 404, 'SUBSCRIPTION_NOT_FOUND');
    if (sub.provider === 'razorpay' && razorpayEnabled()) {
      if (!payment?.razorpay_payment_id || !payment?.razorpay_signature ||
          !verifyRazorpaySignature(sub.provider_ref, payment.razorpay_payment_id, payment.razorpay_signature)) {
        throw new AppError('Payment could not be verified.', 402, 'PAYMENT_NOT_VERIFIED');
      }
      return this.settle(sub,payment.razorpay_payment_id);
    }
    if (sub.provider === 'mock' && config.nodeEnv === 'test' && config.paymentProvider === 'mock') return this.settle(sub);
    throw new AppError('Payment could not be verified.',402,'PAYMENT_NOT_VERIFIED');
  }

  public static async webhook(raw:Buffer, signature:string) {
    if (!razorpayEnabled()) throw new AppError('Payments disabled.',503);
    const expected = crypto.createHmac('sha256',config.razorpay.webhookSecret).update(raw).digest();
    if (!/^[a-f0-9]{64}$/.test(signature) || !crypto.timingSafeEqual(expected,Buffer.from(signature,'hex')))
      throw new AppError('Webhook authentication failed.',401);
    const event = JSON.parse(raw.toString('utf8'));
    if (!['order.paid','payment.captured','refund.processed'].includes(event.event)) return;
    const payment = event.payload?.payment?.entity;
    const id = payment?.id || event.payload?.refund?.entity?.payment_id;
    if (!id) throw new AppError('Missing payment reference.');
    const db = getDatabase();
    const sub = event.event==='refund.processed'
      ? db.prepare('SELECT s.* FROM subscriptions s JOIN razorpay_receipts r ON r.subscription_id=s.id WHERE r.payment_id=?').get(id)
      : db.prepare("SELECT * FROM subscriptions WHERE provider='razorpay' AND provider_ref=?").get(payment?.order_id || '');
    if (sub) await this.settle(sub,id);
  }

  private static async settle(sub:any,paymentId?:string) {
    const db = getDatabase();
    const subscriptionId = sub.id;
    if (paymentId) {
      if (!/^pay_[a-zA-Z0-9]+$/.test(paymentId)) throw new AppError('Invalid payment reference.',402);
      const p = await gateway('payments/'+paymentId);
      if (p.order_id!==sub.provider_ref || p.id!==paymentId || p.amount!==sub.amount_inr*100 || p.currency!=='INR')
        throw new AppError('The payment does not match this order.',402,'PAYMENT_MISMATCH');
      if (p.status==='refunded' || (p.amount_refunded ?? 0)>=p.amount) {
        db.prepare("UPDATE subscriptions SET status='REFUNDED' WHERE id=?").run(subscriptionId);
        return {subscriptionId,status:'REFUNDED'};
      }
      if (p.status!=='captured' || p.captured!==true) throw new AppError('Payment awaiting capture. Check your plan before paying again.',409,'AWAITING_CAPTURE');
    }
    const plan = PLANS[sub.plan_id];
    const now = new Date();
    const exp = new Date(now.getTime() + plan.durationDays * 864e5).toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      const changed = db.prepare("UPDATE subscriptions SET status='ACTIVE', activated_at=?, expires_at=? WHERE id=? AND status='PENDING'").run(now.toISOString(),exp,subscriptionId);
      if (changed.changes && paymentId) db.prepare('INSERT INTO razorpay_receipts VALUES(?,?,?,?)').run(paymentId,sub.provider_ref,subscriptionId,now.toISOString());
      const current = db.prepare('SELECT status, expires_at AS expiresAt FROM subscriptions WHERE id=?').get(subscriptionId)!;
      db.exec('COMMIT');
      return { subscriptionId,...current };
    } catch(err) { db.exec('ROLLBACK'); throw err; }
  }
}
