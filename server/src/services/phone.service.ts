import { randomUUID } from 'node:crypto';
import { config } from '../config/index.js';
import { getDatabase } from '../db/connection.js';
import { AppError } from '../middlewares/error.js';

export const phoneEnabled = () => Boolean(config.twilio.key && config.twilio.secret && config.twilio.service);
const invalid = () => new AppError('Incorrect or expired code. Try again or request a new OTP.', 401, 'INVALID_OTP');
const unavailable = () => new AppError('SMS sign-in is unavailable. Please try again later.', 503, 'SMS_UNAVAILABLE');

export function indianMobile(value: unknown) {
  const match = typeof value === 'string' && value.replace(/[\s-]/g, '').match(/^(?:\+?91)?([6-9]\d{9})$/);
  if (!match) throw new AppError('Enter a valid Indian mobile number.', 400, 'INVALID_PHONE');
  return '+91' + match[1];
}

async function verifyApi(path: 'Verifications' | 'VerificationCheck', fields: Record<string,string>) {
  const { key, secret, service } = config.twilio;
  if (!phoneEnabled()) throw unavailable();
  const response = await fetch('https://verify.twilio.com/v2/Services/' + encodeURIComponent(service) + '/' + path, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { Authorization: 'Basic ' + Buffer.from(key + ':' + secret).toString('base64') },
    body: new URLSearchParams(fields),
  }).catch(() => null);
  if (response?.status === 429) throw new AppError('Please wait before trying again.', 429, 'SMS_LIMIT');
  if (path === 'VerificationCheck' && [400,404].includes(response?.status || 0)) throw invalid();
  if (!response?.ok) throw unavailable();
  return await response.json().catch(() => { throw unavailable(); }) as {sid:string; status:string; to:string};
}

export async function startOtp(value: unknown, userId?: string) {
  if (!phoneEnabled()) throw unavailable();
  const phone = indianMobile(value);
  const db = getDatabase();
  const now = Date.now();
  db.prepare('DELETE FROM phone_challenges WHERE sent_at < ?').run(now - 86400000);
  const row = db.prepare('SELECT COUNT(*) AS n, MAX(sent_at) AS last FROM phone_challenges WHERE phone = ?').get(phone) as {n:number;last:number|null};
  if (row.n >= 6 || (row.last && now - row.last < 60000)) {
    throw new AppError('Please wait before requesting another code. Limit 6 per day.', 429, 'SMS_LIMIT');
  }
  const daily = db.prepare('SELECT COUNT(*) AS total FROM phone_challenges').get() as {total:number};
  if (daily.total >= (Number(process.env.OTP_DAILY_LIMIT) || 100)) throw new AppError('SMS daily limit reached. Try another sign-in method.',429,'SMS_DAILY_LIMIT');
  const id = randomUUID();
  db.prepare('INSERT INTO phone_challenges(id, phone, user_id, sent_at) VALUES (?,?,?,?)').run(id, phone, userId || null, now);
  const result = await verifyApi('Verifications', { To: phone, Channel: 'sms' });
  if (result.status !== 'pending' || result.to !== phone || !result.sid) throw unavailable();
  db.prepare('UPDATE phone_challenges SET consumed = 1 WHERE phone = ? AND sent_at < ?').run(phone, now);
  db.prepare('UPDATE phone_challenges SET sid = ? WHERE id = ?').run(result.sid, id);
  return { challengeId:id, retryAfterSeconds:60 };
}

export async function checkOtp(id: unknown, code: unknown, userId?: string) {
  if (typeof id !== 'string' || typeof code !== 'string' || !/^\d{4,10}$/.test(code)) throw invalid();
  const db = getDatabase();
  const row = db.prepare(`UPDATE phone_challenges SET attempts = attempts+1
    WHERE id=? AND user_id IS ? AND sid IS NOT NULL AND attempts<5 AND consumed=0 AND sent_at>?
    RETURNING sid,phone`).get(id,userId || null, Date.now()-600000) as {sid:string; phone:string}|undefined;
  if (!row) throw invalid();
  const result = await verifyApi('VerificationCheck', { VerificationSid:row.sid, Code:code });
  if (result.status !== 'approved' || result.to !== row.phone || result.sid !== row.sid) throw invalid();
  const changed = db.prepare('UPDATE phone_challenges SET consumed=1 WHERE id=? AND consumed=0 AND sent_at>?').run(id,Date.now()-600000);
  if (!changed.changes) throw invalid();
  return row.phone;
}
