import { AuthService } from '../services/auth.service.js';
import { checkOtp, startOtp, phoneEnabled } from '../services/phone.service.js';
import { config } from '../config/index.js';
import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller.js';
import { authenticateToken } from '../middlewares/auth.js';
import { createRateLimiter } from '../middlewares/rateLimit.js';

export const authRouter = Router();

// Rate limit login/register to 20 attempts per 15 minutes per IP
const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  message: 'Too many authentication attempts. Please try again in 15 minutes.'
});

authRouter.post('/register', authLimiter, AuthController.register);
authRouter.post('/login', authLimiter, AuthController.login);
authRouter.get('/me', authenticateToken, AuthController.getMe);
authRouter.get('/sessions', authenticateToken, AuthController.getSessions);
authRouter.post('/sessions/:id/revoke', authenticateToken, AuthController.revokeSession);
authRouter.post('/logout', authenticateToken, AuthController.logout);

authRouter.get('/providers', (_req, res) => {
  res.set('Cache-Control','no-store').json({success:true,data:{ googleClientId:config.googleClientId, phoneOtp:phoneEnabled() }});
});
const smsLimit = createRateLimiter({windowMs:900000, maxRequests:5, message:'Too many SMS requests. Try again in 15 minutes.'});
for (const link of [false,true]) {
  // Only the authenticated routes may attach a second sign-in method.
  const prefix = link ? '/link' : '';
  const guard = link ? [authenticateToken] : [];
  authRouter.post(prefix+'/otp/start', ...guard, smsLimit, async (req,res) => {
    res.json({success:true,data:await startOtp(req.body?.phone,req.user?.id)});
  });
  authRouter.post(prefix+'/otp/verify', ...guard, authLimiter, async (req,res) => {
    const phone = await checkOtp(req.body?.challengeId,req.body?.code,req.user?.id);
    const data = AuthService.externalLogin('phone',phone,{userAgent:req.get('user-agent'),ip:req.ip},req.user?.id);
    res.json({success:true,data});
  });
}
authRouter.post('/link/google', authenticateToken, authLimiter, async (req,res) => {
  const data = await AuthService.googleLogin(req.body?.googleCredential,{userAgent:req.get('user-agent'),ip:req.ip},req.user!.id);
  res.json({success:true,data});
});
