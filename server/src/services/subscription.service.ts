import { getDatabase } from '../db/connection.js';
import { AppError } from '../middlewares/error.js';
import { config } from '../config/index.js';
import crypto from 'node:crypto';

/** Authoritative plan catalog: the client never decides price or limits. Keep in sync with src/domain/monetization/plans.ts */
export const PLANS: Record<string, { name: string; priceINR: number; durationDays: number; revealsLimit: number }> = {
  BUYER_FREE: { name: 'Free Buyer Allowance', priceINR: 0, durationDays: 365, revealsLimit: 3 },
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

async function createRazorpayOrder(amountINR: number, receipt: string): Promise<string> {
  const auth = Buffer.from(`${config.razorpay.keyId}:${config.razorpay.keySecret}`).toString('base64');
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Basic ${auth}` },
    body: JSON.stringify({ amount: amountINR * 100, currency: 'INR', receipt }),
  });
  if (!res.ok) throw new AppError('Could not start the payment. Please try again.', 502, 'PAYMENT_PROVIDER_ERROR');
  const order = (await res.json()) as { id: string };
  return order.id;
}

const FREE_REVEALS = PLANS.BUYER_FREE.revealsLimit;

export class SubscriptionService {
  /** Monthly contact-reveal allowance for this user (best active paid plan, else free tier). */
  public static revealAllowance(userId: string): number {
    const row = getDatabase().prepare(
      "SELECT MAX(reveals_limit) AS m FROM subscriptions WHERE user_id = ? AND status = 'ACTIVE' AND plan_id LIKE 'BUYER_%' AND expires_at > ?"
    ).get(userId, new Date().toISOString()) as { m: number | null };
    return Math.max(FREE_REVEALS, Number(row?.m || 0));
  }

  public static getMine(userId: string) {
    const db = getDatabase();
    const active = db.prepare(
      "SELECT id, plan_id AS planId, reveals_limit AS revealsLimit, activated_at AS activatedAt, expires_at AS expiresAt FROM subscriptions WHERE user_id = ? AND status = 'ACTIVE' AND expires_at > ? ORDER BY expires_at DESC"
    ).all(userId, new Date().toISOString());
    return { active, revealAllowance: this.revealAllowance(userId), paymentsEnabled: config.paymentProvider !== 'none' };
  }

  /** Step 1: create a pending subscription (a payment intent). Free plans activate immediately. */
  public static async checkout(userId: string, planId: string) {
    const plan = PLANS[planId];
    if (!plan) throw new AppError('Unknown plan.', 400, 'UNKNOWN_PLAN');
    const db = getDatabase();
    const now = new Date();
    const id = `sub-${Date.now()}-${Math.floor(Math.random() * 100000)}`;

    if (plan.priceINR === 0) {
      const exp = new Date(now.getTime() + plan.durationDays * 864e5).toISOString();
      db.prepare("INSERT INTO subscriptions (id, user_id, plan_id, status, amount_inr, provider, reveals_limit, created_at, activated_at, expires_at) VALUES (?,?,?,?,?,?,?,?,?,?)")
        .run(id, userId, planId, 'ACTIVE', 0, 'free', plan.revealsLimit, now.toISOString(), now.toISOString(), exp);
      return { subscriptionId: id, status: 'ACTIVE', requiresPayment: false };
    }
    if (config.paymentProvider === 'none') {
      throw new AppError('Online payments are not enabled on this server yet. No payment was taken.', 503, 'PAYMENTS_DISABLED');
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

  /** Step 2: confirm payment. The mock provider confirms on request (dev/demo only); a real gateway must verify its signature/webhook here. */
  public static confirm(userId: string, subscriptionId: string, payment?: { razorpay_payment_id?: string; razorpay_signature?: string }) {
    const db = getDatabase();
    const sub = db.prepare('SELECT * FROM subscriptions WHERE id = ? AND user_id = ?').get(subscriptionId, userId) as any;
    if (!sub) throw new AppError('Subscription not found.', 404, 'SUBSCRIPTION_NOT_FOUND');
    if (sub.status === 'ACTIVE') return { subscriptionId, status: 'ACTIVE', expiresAt: sub.expires_at };
    if (config.paymentProvider === 'razorpay') {
      if (!payment?.razorpay_payment_id || !payment?.razorpay_signature ||
          !verifyRazorpaySignature(sub.provider_ref, payment.razorpay_payment_id, payment.razorpay_signature)) {
        throw new AppError('Payment could not be verified.', 402, 'PAYMENT_NOT_VERIFIED');
      }
      db.prepare('UPDATE subscriptions SET provider_ref = ? WHERE id = ?').run(`${sub.provider_ref}|${payment.razorpay_payment_id}`, subscriptionId);
    } else if (config.paymentProvider !== 'mock') {
      throw new AppError('Payment could not be verified.', 402, 'PAYMENT_NOT_VERIFIED');
    }
    const plan = PLANS[sub.plan_id];
    const now = new Date();
    const exp = new Date(now.getTime() + plan.durationDays * 864e5).toISOString();
    db.prepare("UPDATE subscriptions SET status = 'ACTIVE', activated_at = ?, expires_at = ? WHERE id = ? AND status = 'PENDING'").run(now.toISOString(), exp, subscriptionId);
    return { subscriptionId, status: 'ACTIVE', expiresAt: exp };
  }
}
