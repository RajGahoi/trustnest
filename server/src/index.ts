import { app } from './app.js';
import { config } from './config/index.js';
import { runMigrations } from './db/migrate.js';
import { seedDatabase } from './db/seed.js';
import { SavedSearchService } from './services/savedSearch.service.js';
import { getDatabase } from './db/connection.js';

async function bootstrap() {
  try {
    // 1. Run migrations
    runMigrations();

    // 2. Check if categories exist, if not seed database
    const db = getDatabase();
    const catCount = (db.prepare('SELECT COUNT(*) as count FROM categories').get() as any).count;
    if (catCount === 0) {
      console.log('[Bootstrap] Empty database detected, running seeds...');
      // Production starts clean (categories only). Set SEED_DEMO_DATA=true to load the demo listings and accounts.
      const demo = process.env.NODE_ENV !== 'production' || process.env.SEED_DEMO_DATA === 'true';
      seedDatabase({ demo });
    }

    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    if (adminEmail) {
      const updated = db.prepare("UPDATE users SET role = 'ADMIN' WHERE lower(email) = ? AND role != 'ADMIN'").run(adminEmail);
      if (updated.changes > 0) console.log(`[Bootstrap] Promoted ${adminEmail} to ADMIN`);
    }

    // 3. Start server
    // Hourly saved-search digest (no-op unless SMTP is configured)
    setInterval(() => { SavedSearchService.runAlerts().catch(err => console.error('[alerts] failed:', err)); }, 60 * 60 * 1000).unref();
    app.listen(config.port, () => {
      console.log(`[TrustNest Server] Production API running on http://localhost:${config.port}`);
      console.log(`[TrustNest Server] Health check: http://localhost:${config.port}/api/v1/health`);
    });
  } catch (err) {
    console.error('[Bootstrap Error] Failed to start server:', err);
    process.exit(1);
  }
}

bootstrap();
