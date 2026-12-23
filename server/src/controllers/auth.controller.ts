import { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/auth.service.js';

export class AuthController {
  public static async register(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password, name, phone, role } = req.body;
      const result = await AuthService.register({ email, password, name, phone, role }, { userAgent: req.get('user-agent') || '', ip: req.ip || '' });

      res.status(201).json({
        success: true,
        data: result
      });
    } catch (err) {
      next(err);
    }
  }

  public static async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password } = req.body;
      const meta = { userAgent: req.get('user-agent') || '', ip: req.ip || '' };
      const result = req.body.googleCredential
        ? await AuthService.googleLogin(req.body.googleCredential, meta)
        : await AuthService.login({ email, password }, meta);

      res.status(200).json({
        success: true,
        data: result
      });
    } catch (err) {
      next(err);
    }
  }

  public static async getMe(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Not logged in' } });
        return;
      }
      const user = AuthService.getUserById(req.user.id);
      res.status(200).json({
        success: true,
        data: user
      });
    } catch (err) {
      next(err);
    }
  }

  public static async getSessions(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Not logged in' } });
        return;
      }
      const sessions = AuthService.getActiveSessions(req.user.id);
      res.status(200).json({
        success: true,
        data: (sessions as any[]).map(x => ({ ...x, current: x.id === req.sessionId }))
      });
    } catch (err) {
      next(err);
    }
  }

  public static async revokeSession(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Not logged in' } });
        return;
      }
      const sessionId = req.params.id as string;
      const success = AuthService.revokeSession(sessionId, req.user.id);
      res.status(200).json({
        success,
        message: 'Session successfully revoked.'
      });
    } catch (err) {
      next(err);
    }
  }

  public static async logout(req: Request, res: Response) {
    if (req.sessionId) AuthService.revokeCurrent(req.sessionId);
    res.status(200).json({
      success: true,
      message: 'Logged out successfully.'
    });
  }
}
