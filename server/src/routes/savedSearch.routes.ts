import { Router } from 'express';
import { authenticateToken } from '../middlewares/auth.js';
import { SavedSearchService } from '../services/savedSearch.service.js';

export const savedSearchRouter = Router();
savedSearchRouter.use(authenticateToken);

savedSearchRouter.get('/', (req, res, next) => {
  try { res.json({ success: true, data: SavedSearchService.list(req.user!.id) }); } catch (e) { next(e); }
});
savedSearchRouter.post('/', (req, res, next) => {
  try { res.status(201).json({ success: true, data: SavedSearchService.create(req.user!.id, req.body?.name, req.body?.filters, req.body?.emailAlerts !== false) }); } catch (e) { next(e); }
});
savedSearchRouter.delete('/:id', (req, res, next) => {
  try { SavedSearchService.remove(req.user!.id, req.params.id); res.json({ success: true, data: { deleted: true } }); } catch (e) { next(e); }
});
