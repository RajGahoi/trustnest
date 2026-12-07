/**
 * Bootstrap the first admin on a fresh database:
 *   npm run make-admin -- you@example.com [ADMIN|MODERATOR|USER]
 * The person must have registered on the site first. Run it on the server (or the host's shell).
 */
import { runMigrations } from '../db/migrate.js';
import { getDatabase } from '../db/connection.js';

const [email, role = 'ADMIN'] = process.argv.slice(2);
if (!email || !['ADMIN', 'MODERATOR', 'USER'].includes(role)) {
  console.error('Usage: npm run make-admin -- <email> [ADMIN|MODERATOR|USER]');
  process.exit(1);
}
runMigrations();
const db = getDatabase();
const user = db.prepare('SELECT id, email FROM users WHERE LOWER(email) = LOWER(?)').get(email.trim()) as { id: string; email: string } | undefined;
if (!user) {
  console.error(`No account found for ${email}. Register on the site first, then run this again.`);
  process.exit(1);
}
db.prepare('UPDATE users SET role = ?, updated_at = ? WHERE id = ?').run(role, new Date().toISOString(), user.id);
db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(new Date().toISOString(), user.id);
console.log(`${user.email} is now ${role}. They must sign in again.`);
