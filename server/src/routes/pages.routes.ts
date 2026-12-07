import { Router } from 'express';
import { getDatabase } from '../db/connection.js';

/** Public: read published CMS pages. Editing lives under /api/v1/admin/pages. */
export const pagesRouter = Router();

pagesRouter.get('/', (_req, res, next) => {
  try {
    res.json({ success: true, data: getDatabase().prepare('SELECT slug, title FROM content_pages WHERE published = 1 ORDER BY title').all() });
  } catch (e) { next(e); }
});

pagesRouter.get('/:slug', (req, res, next) => {
  try {
    const row = getDatabase().prepare('SELECT slug, title, body, updated_at AS updatedAt FROM content_pages WHERE slug = ? AND published = 1').get(req.params.slug);
    if (!row) return void res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Page not found.' } });
    res.json({ success: true, data: row });
  } catch (e) { next(e); }
});
