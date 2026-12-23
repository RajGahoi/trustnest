import { Request, Response, NextFunction } from 'express';

interface RateLimitRecord {
  count: number;
  resetAt: number;
}



export function createRateLimiter(options: { windowMs: number; maxRequests: number; message?: string }) {
  const rateLimitStore = new Map<string, RateLimitRecord>();
  const cleanup = setInterval(() => {
    for (const [key, record] of rateLimitStore) if (record.resetAt < Date.now()) rateLimitStore.delete(key);
  }, options.windowMs);
  cleanup.unref();
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.baseUrl || req.path}:${ip}`;
    const now = Date.now();

    const record = rateLimitStore.get(key);

    if (!record || now > record.resetAt) {
      rateLimitStore.set(key, {
        count: 1,
        resetAt: now + options.windowMs
      });
      return next();
    }

    if (record.count >= options.maxRequests) {
      const retryAfterSeconds = Math.ceil((record.resetAt - now) / 1000);
      res.set('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: options.message || 'Too many requests. Please slow down and try again later.',
          retryAfterSeconds
        }
      });
      return;
    }

    record.count += 1;
    next();
  };
}
