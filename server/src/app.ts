import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import { config } from './config/index.js';
import { authRouter } from './routes/auth.routes.js';
import { listingRouter } from './routes/listing.routes.js';
import { categoryRouter } from './routes/category.routes.js';
import { leadRouter } from './routes/lead.routes.js';
import { messageRouter } from './routes/message.routes.js';
import { adminRouter } from './routes/admin.routes.js';
import { pagesRouter } from './routes/pages.routes.js';
import { seoRouter } from './routes/seo.routes.js';
import { savedSearchRouter } from './routes/savedSearch.routes.js';
import { subscriptionRouter } from './routes/subscription.routes.js';
import { SubscriptionService } from './services/subscription.service.js';
import { documentRouter } from './routes/document.routes.js';
import { notFoundHandler, errorHandler } from './middlewares/error.js';
import { getDatabaseInfo } from './db/connection.js';

export const app = express();
if (process.env.TRUST_PROXY_HOPS === '1') app.set('trust proxy', 1);

// Security Headers via Helmet
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    // Keep the Google sign-in popup connected when this server hosts the frontend.
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    referrerPolicy: { policy: config.corsOrigins.every(origin => /^http:\/\/localhost(:\d+)?$/.test(origin))
      ? 'no-referrer-when-downgrade' : 'strict-origin-when-cross-origin' },
    // Frontend HTML carries its own CSP <meta> tag; disabling helmet CSP avoids blocking static assets
    contentSecurityPolicy: false
  })
);

// CORS
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, postman)
      if (!origin) return callback(null, true);
      const isLocalDevelopmentOrigin = config.nodeEnv !== 'production' && origin.startsWith('http://localhost:');
      if (config.corsOrigins.includes(origin) || isLocalDevelopmentOrigin) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS.'));
    },
    credentials: true
  })
);

app.post('/api/v1/subscriptions/razorpay/webhook', express.raw({type:'application/json',limit:'256kb'}),async (req,res) => {
  if (!Buffer.isBuffer(req.body)) return res.sendStatus(415);
  await SubscriptionService.webhook(req.body,req.get('x-razorpay-signature') || '');
  res.sendStatus(200);
});
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static uploads directory with caching
app.use('/uploads', express.static(config.uploadDir, { maxAge: '1d' }));

// Health Check
app.get('/api/v1/health', (req, res) => {
  res.status(200).json({
    status: 'HEALTHY',
    service: 'TrustNest Production API',
    version: '2.0.0',
    database: getDatabaseInfo(),
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime())
  });
});

// API Routes
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/listings', listingRouter);
app.use('/api/v1/categories', categoryRouter);
app.use('/api/v1/leads', leadRouter);
app.use('/api/v1/messages', messageRouter);
app.use('/api/v1/admin', adminRouter);
app.use('/api/v1/documents', documentRouter);
app.use('/api/v1/subscriptions', subscriptionRouter);
app.use('/api/v1/saved-searches', savedSearchRouter);
app.use('/api/v1/pages', pagesRouter);
app.use('/seo', seoRouter);

import fs from 'node:fs';

// Serve built frontend (dist/) when present (e.g. Railway / Docker production)
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use('/trustnest', express.static(distDir, { maxAge: '1d' }));
  app.use(express.static(distDir, { maxAge: '1d' }));
  app.get(/^(?!\/api\/|\/uploads\/|\/seo\/).*/, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// 404 & Centralized Error Handler
app.use(notFoundHandler);
app.use(errorHandler);
