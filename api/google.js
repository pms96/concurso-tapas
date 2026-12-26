// Acceso con Google (OAuth 2.0, código de autorización). La misma ruta inicia y recibe la vuelta.
import { randomBytes } from 'node:crypto';
import { tx } from '../lib/db.js';
import { cookie, getCookie, googleOn, origin, startSession } from '../lib/session.js';

const TMP = 'tapas_oauth';

function go(url, ...cookies) {
  const h = new Headers({ Location: url, 'Cache-Control': 'no-store' });
  for (const c of cookies) h.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers: h });
}

export async function GET(req) {
  const q = new URL(req.url).searchParams;
  const redirect = origin(req) + '/api/google';
  if (!googleOn()) return go('/?error=google');

  if (!q.has('state')) {
    const state = randomBytes(16).toString('hex');
    const nonce = randomBytes(16).toString('hex');
    const code = /^[A-Z0-9]{6}$/.test(q.get('c') || '') ? q.get('c') : '';
    const p = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: redirect, response_type: 'code',
      scope: 'openid email profile', state, nonce, prompt: 'select_account',
    });
    return go('https://accounts.google.com/o/oauth2/v2/auth?' + p, cookie(req, TMP, `${state}.${nonce}.${code}`, 600));
  }

  const [state, nonce, code] = getCookie(req, TMP).split('.');
  const back = extra => '/?' + new URLSearchParams({ ...(code ? { c: code } : {}), ...extra });
  const clear = cookie(req, TMP, '', 0);
  try {
    if (!state || state !== q.get('state') || !q.get('code')) throw new Error('Estado no válido o acceso cancelado');
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({
        code: q.get('code'), client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirect, grant_type: 'authorization_code',
      }),
    });
    if (!r.ok) throw new Error('Google respondió ' + r.status);
    // El token llega directamente de Google por TLS, así que basta con validar su contenido.
    const { id_token } = await r.json();
    const t = JSON.parse(Buffer.from(id_token.split('.')[1], 'base64url').toString());
    const ok = t.aud === process.env.GOOGLE_CLIENT_ID && t.nonce === nonce && t.exp * 1000 > Date.now()
      && ['https://accounts.google.com', 'accounts.google.com'].includes(t.iss) && t.sub && t.email_verified;
    if (!ok) throw new Error('Token de Google no válido');
    const session = await tx(async c => {
      const u = await c.query(
        `INSERT INTO users (google_sub,email,name) VALUES ($1,$2,$3)
         ON CONFLICT (google_sub) DO UPDATE SET email=excluded.email, name=excluded.name RETURNING id`,
        [t.sub, t.email, t.given_name || t.name || '']);
      return startSession(req, c, u.rows[0].id);
    });
    return go(back({}), session, clear);
  } catch (e) {
    console.error('Acceso con Google:', e.message);
    return go(back({ error: 'google' }), clear);
  }
}
