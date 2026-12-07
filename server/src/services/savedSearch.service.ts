import { getDatabase } from '../db/connection.js';
import { AppError } from '../middlewares/error.js';
import { sendMail, isMailConfigured, escapeHtml } from './mail.service.js';

export interface SearchFilters {
  city?: string;
  categorySlug?: string;
  minPrice?: number;
  maxPrice?: number;
  minBedrooms?: number;
}

const MAX_PER_USER = 10;

function clean(f: any): SearchFilters {
  const out: SearchFilters = {};
  if (typeof f?.city === 'string' && f.city.trim()) out.city = f.city.trim().slice(0, 60);
  if (typeof f?.categorySlug === 'string' && f.categorySlug.trim()) out.categorySlug = f.categorySlug.trim().slice(0, 60);
  for (const k of ['minPrice', 'maxPrice', 'minBedrooms'] as const) {
    const n = Number(f?.[k]);
    if (Number.isFinite(n) && n > 0) out[k] = n;
  }
  return out;
}

/** SQL for "published listings created after X that match these filters". */
function matchQuery(filters: SearchFilters, since: string) {
  const where = ["status = 'PUBLISHED'", 'created_at > ?'];
  const args: any[] = [since];
  if (filters.city) { where.push('LOWER(city) = LOWER(?)'); args.push(filters.city); }
  if (filters.categorySlug) { where.push('category_slug = ?'); args.push(filters.categorySlug); }
  if (filters.minPrice) { where.push('price >= ?'); args.push(filters.minPrice); }
  if (filters.maxPrice) { where.push('price <= ?'); args.push(filters.maxPrice); }
  if (filters.minBedrooms) { where.push("CAST(json_extract(attributes_json, '$.bedrooms') AS INTEGER) >= ?"); args.push(filters.minBedrooms); }
  return { sql: `SELECT id, slug, title, formatted_price, locality, city FROM listings WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT 10`, args };
}

export class SavedSearchService {
  public static list(userId: string) {
    const rows = getDatabase().prepare('SELECT id, name, filters_json, email_alerts, created_at FROM saved_searches WHERE user_id = ? ORDER BY created_at DESC').all(userId) as any[];
    return rows.map(r => ({ id: r.id, name: r.name, filters: JSON.parse(r.filters_json), emailAlerts: Boolean(r.email_alerts), createdAt: r.created_at }));
  }

  public static create(userId: string, name: string, filters: unknown, emailAlerts = true) {
    const db = getDatabase();
    const cleanName = String(name || '').trim().slice(0, 80);
    if (!cleanName) throw new AppError('Give this search a name.', 400, 'NAME_REQUIRED');
    const f = clean(filters);
    if (Object.keys(f).length === 0) throw new AppError('Choose at least one filter (city, type, price or bedrooms) to save.', 400, 'FILTERS_REQUIRED');
    const count = db.prepare('SELECT COUNT(*) AS c FROM saved_searches WHERE user_id = ?').get(userId) as { c: number };
    if (count.c >= MAX_PER_USER) throw new AppError(`You can save up to ${MAX_PER_USER} searches. Delete one first.`, 400, 'LIMIT_REACHED');
    const id = `ss-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const now = new Date().toISOString();
    db.prepare('INSERT INTO saved_searches (id, user_id, name, filters_json, email_alerts, last_alert_at, created_at) VALUES (?,?,?,?,?,?,?)')
      .run(id, userId, cleanName, JSON.stringify(f), emailAlerts ? 1 : 0, now, now);
    return { id, name: cleanName, filters: f, emailAlerts };
  }

  public static remove(userId: string, id: string) {
    const r = getDatabase().prepare('DELETE FROM saved_searches WHERE id = ? AND user_id = ?').run(id, userId);
    if (r.changes === 0) throw new AppError('Saved search not found.', 404, 'NOT_FOUND');
  }

  /**
   * Emails each user a digest of listings published since their last alert.
   * last_alert_at only advances after a successful send, so a mail outage never drops alerts.
   */
  public static async runAlerts(): Promise<{ checked: number; emailed: number }> {
    if (!isMailConfigured()) return { checked: 0, emailed: 0 };
    const db = getDatabase();
    const searches = db.prepare(`
      SELECT s.id, s.name, s.filters_json, s.last_alert_at, u.email, u.name AS user_name
      FROM saved_searches s JOIN users u ON u.id = s.user_id WHERE s.email_alerts = 1
    `).all() as any[];
    let emailed = 0;
    for (const s of searches) {
      const { sql, args } = matchQuery(JSON.parse(s.filters_json), s.last_alert_at);
      const found = db.prepare(sql).all(...args) as any[];
      if (found.length === 0) continue;
      const lines = found.map(l => `${l.title} - ${l.formatted_price} (${l.locality}, ${l.city})`);
      const ok = await sendMail({
        to: s.email,
        subject: `${found.length} new propert${found.length === 1 ? 'y' : 'ies'} for "${s.name}"`,
        text: `Hi ${s.user_name},\n\nNew listings matching your saved search "${s.name}":\n\n${lines.join('\n')}\n\nOpen TrustNest to view them.`,
        html: `<p>Hi ${escapeHtml(s.user_name)},</p><p>New listings matching your saved search <b>${escapeHtml(s.name)}</b>:</p><ul>${found.map(l => `<li>${escapeHtml(l.title)} - ${escapeHtml(l.formatted_price)} (${escapeHtml(l.locality)}, ${escapeHtml(l.city)})</li>`).join('')}</ul>`,
      });
      if (ok) {
        db.prepare('UPDATE saved_searches SET last_alert_at = ? WHERE id = ?').run(new Date().toISOString(), s.id);
        emailed++;
      }
    }
    return { checked: searches.length, emailed };
  }
}
