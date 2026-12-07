import { getDatabase } from '../db/connection.js';
import { AppError } from '../middlewares/error.js';

export const BADGES = ['RERA', 'OWNER', 'ZERO_BROKERAGE'] as const;
export type BadgeType = (typeof BADGES)[number];
const STATUSES = ['APPROVED', 'REJECTED', 'REVOKED'] as const;

interface Reviewer { id: string; name: string; role: string }

export class BadgeService {
  /** Published/pending listings with the seller's claims and the current badge decisions, for the admin screen. */
  public static queue() {
    const db = getDatabase();
    const rows = db.prepare(`
      SELECT id, title, city, seller_name, seller_type, status, attributes_json
      FROM listings WHERE status IN ('PUBLISHED', 'SUBMITTED', 'PENDING_REVIEW')
      ORDER BY created_at DESC LIMIT 200
    `).all() as any[];
    const badges = db.prepare('SELECT listing_id, badge, status, evidence_note, reviewer_name, reviewed_at FROM listing_badges').all() as any[];
    return rows.map(r => {
      let attrs: Record<string, any> = {};
      try { attrs = JSON.parse(r.attributes_json || '{}'); } catch { /* ignore */ }
      return {
        id: r.id, title: r.title, city: r.city, sellerName: r.seller_name, sellerType: r.seller_type, status: r.status,
        claims: { reraId: attrs.reraId || null, zeroBrokerage: attrs.zeroBrokerage === true },
        badges: badges.filter(b => b.listing_id === r.id).map(b => ({
          badge: b.badge, status: b.status, evidenceNote: b.evidence_note, reviewer: b.reviewer_name, reviewedAt: b.reviewed_at,
        })),
      };
    });
  }

  /** An admin/moderator records a decision. An evidence note is mandatory so every badge is auditable. */
  public static decide(listingId: string, badge: string, status: string, evidenceNote: string, reviewer: Reviewer) {
    if (!(BADGES as readonly string[]).includes(badge)) throw new AppError('Unknown badge.', 400, 'UNKNOWN_BADGE');
    if (!(STATUSES as readonly string[]).includes(status)) throw new AppError('Unknown decision.', 400, 'UNKNOWN_DECISION');
    const note = String(evidenceNote || '').trim();
    if (note.length < 10) throw new AppError('Describe what you checked (at least 10 characters), e.g. "RERA number matches project on the state RERA website".', 400, 'EVIDENCE_REQUIRED');

    const db = getDatabase();
    const listing = db.prepare('SELECT id, title, attributes_json FROM listings WHERE id = ?').get(listingId) as any;
    if (!listing) throw new AppError('Listing not found.', 404, 'LISTING_NOT_FOUND');
    if (status === 'APPROVED' && badge === 'RERA') {
      let attrs: Record<string, any> = {};
      try { attrs = JSON.parse(listing.attributes_json || '{}'); } catch { /* ignore */ }
      if (!attrs.reraId) throw new AppError('This listing has no RERA number to verify.', 400, 'NO_RERA_ID');
    }

    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO listing_badges (listing_id, badge, status, evidence_note, reviewer_id, reviewer_name, reviewed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(listing_id, badge) DO UPDATE SET status = excluded.status, evidence_note = excluded.evidence_note,
        reviewer_id = excluded.reviewer_id, reviewer_name = excluded.reviewer_name, reviewed_at = excluded.reviewed_at
    `).run(listingId, badge, status, note, reviewer.id, reviewer.name, now);

    if (badge === 'OWNER') {
      db.prepare('UPDATE listings SET seller_verified = ? WHERE id = ?').run(status === 'APPROVED' ? 1 : 0, listingId);
    }
    db.prepare('INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, target_resource, details, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(`audit-${Date.now()}-${Math.floor(Math.random() * 100000)}`, reviewer.id, reviewer.name, reviewer.role, `BADGE_${status}`, `listing:${listingId}`, `${badge}: ${note}`, now);
    return { listingId, badge, status };
  }
}
