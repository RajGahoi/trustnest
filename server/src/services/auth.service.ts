import { OAuth2Client } from 'google-auth-library';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { getDatabase } from '../db/connection.js';
import { config } from '../config/index.js';
import { AppError } from '../middlewares/error.js';

export interface UserDTO {
  id: string;
  email: string;
  name: string;
  phone: string;
  role: string;
  avatar_url: string | null;
  verified_status: string;
  created_at: string;
}

export interface SessionMeta { userAgent?: string; ip?: string }

export class AuthService {
  /** Creates a server-side session row and returns a JWT bound to it, so logout/revoke really invalidate the token. */
  private static issueSession(user: UserDTO, meta: SessionMeta = {}): string {
    const sid = `sess-${randomUUID()}`;
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, sid },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn as any }
    );
    getDatabase().prepare(`
      INSERT INTO sessions (id, user_id, token_hash, expires_at, user_agent, ip_address, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      sid,
      user.id,
      token.slice(-16),
      new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      (meta.userAgent || '').slice(0, 200) || null,
      (meta.ip || '').slice(0, 64) || null,
      new Date().toISOString()
    );
    return token;
  }

  public static async register(data: {
    email: string;
    password: string;
    name: string;
    phone: string;
    role?: string;
  }, meta: SessionMeta = {}): Promise<{ user: UserDTO; token: string }> {
    const db = getDatabase();

    const normalizedEmail = data.email.trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      throw new AppError('An account with this email address already exists.', 409, 'EMAIL_EXISTS');
    }

    if (!data.password || data.password.length < 8) {
      throw new AppError('Password must be at least 8 characters long.', 400, 'WEAK_PASSWORD');
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(data.password, salt);
    const id = `usr-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const now = new Date().toISOString();
    const role = data.role && ['USER', 'SELLER', 'VENDOR_AGENT', 'VENDOR_ADMIN'].includes(data.role)
      ? data.role
      : 'USER';

    const insertUser = db.prepare(`
      INSERT INTO users (id, email, password_hash, name, phone, role, avatar_url, verified_status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertUser.run(
      id,
      normalizedEmail,
      passwordHash,
      data.name.trim(),
      data.phone.trim(),
      role,
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
      'UNVERIFIED',
      now,
      now
    );

    const user: UserDTO = {
      id,
      email: normalizedEmail,
      name: data.name.trim(),
      phone: data.phone.trim(),
      role,
      avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
      verified_status: 'UNVERIFIED',
      created_at: now
    };

    const token = AuthService.issueSession(user, meta);

    return { user, token };
  }

  public static async googleLogin(credential: string, meta: SessionMeta) {
    const audience = process.env.GOOGLE_CLIENT_ID;
    if (!audience) throw new AppError('Google sign-in is unavailable.', 503, 'GOOGLE_DISABLED');
    const ticket = await new OAuth2Client().verifyIdToken({ idToken: credential, audience }).catch(() => null);
    const identity = ticket?.getPayload();
    if (!identity?.email_verified || !identity.email?.endsWith('@gmail.com')) {
      throw new AppError('Use a verified Gmail account or sign in with a password.', 401, 'INVALID_GOOGLE');
    }
    const row = getDatabase().prepare('SELECT id FROM users WHERE email = ?').get(identity.email.toLowerCase()) as {id:string} | undefined;
    if (!row) throw new AppError('Register with this Gmail address first.', 401, 'REGISTRATION_REQUIRED');
    const user = AuthService.getUserById(row.id);
    return { user, token: AuthService.issueSession(user, meta) };
  }

  public static async login(credentials: {
    email: string;
    password: string;
  }, meta: SessionMeta = {}): Promise<{ user: UserDTO; token: string }> {
    const db = getDatabase();
    const normalizedEmail = credentials.email.trim().toLowerCase();

    const phone = normalizedEmail.replace(/[^0-9]/g, '').slice(-10);
    const byPhone = !normalizedEmail.includes('@') && /^[6-9][0-9]{9}$/.test(phone);
    const match = byPhone ? "replace(replace(replace(phone, ' ', ''), '-', ''), '+', '') IN (?, ?)" : 'email = ?';
    const rows = db.prepare(`
      SELECT id, email, password_hash, name, phone, role, avatar_url, verified_status, created_at
      FROM users WHERE ${match} LIMIT 2
    `).all(...(byPhone ? [phone, "91" + phone] : [normalizedEmail])) as any[];
    const userRow = rows.length === 1 ? rows[0] : null;

    if (!userRow) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const passwordMatch = bcrypt.compareSync(credentials.password, userRow.password_hash);
    if (!passwordMatch) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const user: UserDTO = {
      id: userRow.id,
      email: userRow.email,
      name: userRow.name,
      phone: userRow.phone,
      role: userRow.role,
      avatar_url: userRow.avatar_url,
      verified_status: userRow.verified_status,
      created_at: userRow.created_at
    };

    const token = AuthService.issueSession(user, meta);

    return { user, token };
  }

  public static getUserById(id: string): UserDTO {
    const db = getDatabase();
    const userRow = db.prepare(`
      SELECT id, email, name, phone, role, avatar_url, verified_status, created_at
      FROM users WHERE id = ?
    `).get(id) as UserDTO | undefined;

    if (!userRow) {
      throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
    }

    return userRow;
  }

  public static getActiveSessions(userId: string) {
    const db = getDatabase();
    return db.prepare(`
      SELECT id, expires_at, created_at, user_agent, ip_address, revoked_at
      FROM sessions
      WHERE user_id = ? AND (revoked_at IS NULL)
      ORDER BY created_at DESC
      LIMIT 10
    `).all(userId);
  }

  public static revokeCurrent(sessionId: string): void {
    getDatabase().prepare('UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL').run(new Date().toISOString(), sessionId);
  }

  public static revokeSession(sessionId: string, userId: string): boolean {
    const db = getDatabase();
    const result = db.prepare(`
      UPDATE sessions SET revoked_at = ?
      WHERE id = ? AND user_id = ?
    `).run(new Date().toISOString(), sessionId, userId);
    return result.changes > 0;
  }
}
