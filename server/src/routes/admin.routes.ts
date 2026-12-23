import { Router } from 'express';
import { AdminController } from '../controllers/admin.controller.js';
import { getDatabase } from '../db/connection.js';
import { BadgeService } from '../services/badge.service.js';
import { authenticateToken, requireRole } from '../middlewares/auth.js';

export const adminRouter = Router();

// Only ADMIN and MODERATOR can access admin routes
adminRouter.use(authenticateToken, requireRole(['ADMIN', 'SUPER_ADMIN', 'MODERATOR']));

adminRouter.get('/moderation', AdminController.getModerationQueue);
adminRouter.post('/moderation/decide', AdminController.decideListing);
adminRouter.get('/audit-logs', AdminController.getAuditLogs);
adminRouter.get('/stats', AdminController.getStats);

adminRouter.get('/badges', (_req, res, next) => {
  try { res.json({ success: true, data: BadgeService.queue() }); } catch (e) { next(e); }
});
adminRouter.post('/badges/decide', (req, res, next) => {
  try {
    const { listingId, badge, status, evidenceNote } = req.body || {};
    res.json({ success: true, data: BadgeService.decide(String(listingId || ''), String(badge || ''), String(status || ''), String(evidenceNote || ''), { id: req.user!.id, name: req.user!.name, role: req.user!.role }) });
  } catch (e) { next(e); }
});

// User management: ADMIN / SUPER_ADMIN only (moderators can review badges but not change roles)
adminRouter.get('/users', requireRole(['ADMIN', 'SUPER_ADMIN']), (_req, res, next) => {
  try {
    const rows = getDatabase().prepare('SELECT id, email, name, phone, role, verified_status AS verifiedStatus, created_at AS createdAt FROM users ORDER BY created_at DESC LIMIT 500').all();
    res.json({ success: true, data: rows });
  } catch (e) { next(e); }
});
adminRouter.post('/users/role', requireRole(['ADMIN', 'SUPER_ADMIN']), (req, res, next) => {
  try {
    const { userId, role } = req.body || {};
    if (!['ADMIN', 'MODERATOR', 'USER'].includes(role)) return void res.status(400).json({ success: false, error: { code: 'BAD_ROLE', message: 'Role must be ADMIN, MODERATOR or USER.' } });
    if (userId === req.user!.id) return void res.status(400).json({ success: false, error: { code: 'SELF_CHANGE', message: 'You cannot change your own role.' } });
    const db = getDatabase();
    const target = db.prepare('SELECT id, email, role FROM users WHERE id = ?').get(String(userId)) as any;
    if (!target) return void res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'User not found.' } });
    if (target.role === 'SUPER_ADMIN') return void res.status(403).json({ success: false, error: { code: 'PROTECTED', message: 'A super admin cannot be changed here.' } });
    const now = new Date().toISOString();
    db.prepare('UPDATE users SET role = ?, updated_at = ? WHERE id = ?').run(role, now, target.id);
    db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(now, target.id);
    db.prepare('INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, target_resource, details, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(`audit-${Date.now()}-${Math.floor(Math.random() * 100000)}`, req.user!.id, req.user!.name, req.user!.role, 'ROLE_CHANGED', `user:${target.id}`, `${target.email}: ${target.role} -> ${role}`, now);
    res.json({ success: true, data: { userId: target.id, role } });
  } catch (e) { next(e); }
});

// CMS pages: moderators and admins can edit site pages (About, Terms, Help...)
adminRouter.get('/pages', (_req, res, next) => {
  try { res.json({ success: true, data: getDatabase().prepare('SELECT slug, title, body, published, updated_by AS updatedBy, updated_at AS updatedAt FROM content_pages ORDER BY title').all() }); } catch (e) { next(e); }
});
adminRouter.put('/pages/:slug', (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase();
    const title = String(req.body?.title || '').trim();
    const body = String(req.body?.body || '');
    if (!/^[a-z0-9][a-z0-9-]{1,59}$/.test(slug)) return void res.status(400).json({ success: false, error: { code: 'BAD_SLUG', message: 'Use 2-60 lowercase letters, numbers or hyphens for the page address.' } });
    if (!title || title.length > 120) return void res.status(400).json({ success: false, error: { code: 'BAD_TITLE', message: 'Give the page a title (up to 120 characters).' } });
    if (body.length > 50000) return void res.status(400).json({ success: false, error: { code: 'TOO_LONG', message: 'Page text is too long (50,000 characters max).' } });
    const published = req.body?.published === false ? 0 : 1;
    const now = new Date().toISOString();
    const db = getDatabase();
    db.prepare(`INSERT INTO content_pages (slug, title, body, published, updated_by, updated_at) VALUES (?,?,?,?,?,?)
      ON CONFLICT(slug) DO UPDATE SET title = excluded.title, body = excluded.body, published = excluded.published, updated_by = excluded.updated_by, updated_at = excluded.updated_at`)
      .run(slug, title, body, published, req.user!.name, now);
    db.prepare('INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, target_resource, details, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(`audit-${Date.now()}-${Math.floor(Math.random() * 100000)}`, req.user!.id, req.user!.name, req.user!.role, 'PAGE_SAVED', `page:${slug}`, `${title} (${published ? 'published' : 'draft'})`, now);
    res.json({ success: true, data: { slug, title, published: Boolean(published) } });
  } catch (e) { next(e); }
});
adminRouter.delete('/pages/:slug', requireRole(['ADMIN', 'SUPER_ADMIN']), (req, res, next) => {
  try {
    const r = getDatabase().prepare('DELETE FROM content_pages WHERE slug = ?').run(String(req.params.slug));
    res.status(r.changes ? 200 : 404).json({ success: Boolean(r.changes), data: { deleted: Boolean(r.changes) } });
  } catch (e) { next(e); }
});
