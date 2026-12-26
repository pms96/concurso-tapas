import { createHash, randomBytes } from 'node:crypto';

const NAME = 'tapas';
const DAYS = 30;
const hash = t => createHash('sha256').update(t).digest('hex');

export const googleOn = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export function origin(req) {
  const h = req.headers;
  const host = h.get('x-forwarded-host') || h.get('host') || new URL(req.url).host;
  const proto = h.get('x-forwarded-proto') || new URL(req.url).protocol.replace(':', '');
  return `${proto.split(',')[0]}://${host}`;
}

export function getCookie(req, name) {
  for (const part of (req.headers.get('cookie') || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

export function cookie(req, name, value, seconds) {
  const secure = origin(req).startsWith('https') ? '; Secure' : '';
  return `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; SameSite=Lax${secure}`;
}

export async function currentUser(req, c) {
  const t = getCookie(req, NAME);
  if (!t) return null;
  const r = await c.query(
    'SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()', [hash(t)]);
  return r.rows[0] || null;
}

export async function startSession(req, c, userId) {
  const t = randomBytes(32).toString('hex');
  await c.query('DELETE FROM sessions WHERE expires_at<now()');
  await c.query('INSERT INTO sessions VALUES ($1,$2,now()+make_interval(days=>$3))', [hash(t), userId, DAYS]);
  return cookie(req, NAME, t, DAYS * 86400);
}

export async function endSession(req, c) {
  await c.query('DELETE FROM sessions WHERE token_hash=$1', [hash(getCookie(req, NAME))]);
  return cookie(req, NAME, '', 0);
}
