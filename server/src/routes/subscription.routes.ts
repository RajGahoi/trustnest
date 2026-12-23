import { Router } from 'express';
import { authenticateToken } from '../middlewares/auth.js';
import { createRateLimiter } from '../middlewares/rateLimit.js';
import { SubscriptionService } from '../services/subscription.service.js';

export const subscriptionRouter = Router();
const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 10, message: 'Too many requests. Please try again shortly.' });

subscriptionRouter.get('/me', authenticateToken, (req, res, next) => {
  try { res.json({ success: true, data: SubscriptionService.getMine(req.user!.id) }); } catch (e) { next(e); }
});
subscriptionRouter.post('/checkout', authenticateToken, limiter, async (req, res, next) => {
  try { res.status(201).json({ success: true, data: await SubscriptionService.checkout(req.user!.id, String(req.body?.planId || '')) }); } catch (e) { next(e); }
});
subscriptionRouter.post('/confirm', authenticateToken, limiter, async (req, res, next) => {
  try { res.json({ success: true, data: await SubscriptionService.confirm(req.user!.id, String(req.body?.subscriptionId || ''), { razorpay_payment_id: req.body?.razorpay_payment_id, razorpay_signature: req.body?.razorpay_signature }) }); } catch (e) { next(e); }
});
