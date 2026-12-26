// API JSON: GET /api?a=state&c=CODIGO y POST /api?a=<acción>&c=CODIGO
import { randomInt } from 'node:crypto';
import { tx } from '../lib/db.js';
import { currentUser, endSession, googleOn, startSession } from '../lib/session.js';

const KINDS = ['croqueta', 'gilda', 'tortilla', 'gamba', 'jamon', 'queso', 'salmon', 'dulce'];
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin caracteres que se confunden

class Fail extends Error {
  constructor(message, status = 422) { super(message); this.status = status; }
}
const fail = (m, s) => { throw new Fail(m, s); };
const one = async (c, sql, p) => (await c.query(sql, p)).rows[0];
const all = async (c, sql, p) => (await c.query(sql, p)).rows;
const clean = (v, max, msg) => {
  const s = typeof v === 'string' ? v.replace(/\s+/gu, ' ').trim() : '';
  return s && [...s].length <= max ? s : fail(msg);
};
const json = (body, status = 200, cookies = []) => {
  const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  for (const k of cookies) h.append('Set-Cookie', k);
  return new Response(JSON.stringify(body), { status, headers: h });
};

/** Grupos de mejor a peor; las tapas empatadas comparten grupo. */
async function ranking(c, contest, tapas) {
  const rows = await all(c, `SELECT v.tapa_id id, count(*)::int n, avg(v.sabor)::float s, avg(v.presentacion)::float p, avg(v.originalidad)::float o
    FROM votes v JOIN members m ON m.id=v.member_id AND m.accepted AND m.tapa_id IS DISTINCT FROM v.tapa_id
    WHERE m.contest_id=$1 GROUP BY v.tapa_id`, [contest.id]);
  const round = x => Math.round(x * 1e4) / 1e4;
  const list = rows.map(r => ({ ...tapas.find(t => t.id === r.id), n: r.n, s: round(r.s), p: round(r.p), o: round(r.o), score: round((2 * r.s + r.p + r.o) / 4) }))
    .filter(r => r.name).sort((a, b) => b.score - a.score || b.s - a.s || a.id - b.id);
  const groups = [];
  for (const r of list) {
    const last = groups.at(-1);
    if (last && last[0].score === r.score && last[0].s === r.s) last.push(r); else groups.push([r]);
  }
  return groups;
}

async function state(c, user, code) {
  const out = { google: googleOn(), user: user && { name: user.name, email: user.email }, contest: null, me: null };
  if (!code) {
    out.mine = user ? await all(c, `SELECT k.code, k.name, k.owner_id=$1 AS owner FROM contests k JOIN members m ON m.contest_id=k.id AND m.user_id=$1 ORDER BY k.id DESC LIMIT 20`, [user.id]) : [];
    return out;
  }
  const k = await one(c, 'SELECT k.*, o.name AS owner_name FROM contests k JOIN members o ON o.contest_id=k.id AND o.user_id=k.owner_id WHERE k.code=$1', [code]);
  if (!k) return out;
  const members = await all(c, 'SELECT m.*, u.email FROM members m JOIN users u ON u.id=m.user_id WHERE m.contest_id=$1 ORDER BY m.id', [k.id]);
  const inside = members.filter(m => m.accepted);
  const me = user && members.find(m => m.user_id === user.id);
  const cooks = id => inside.filter(m => m.tapa_id === id).map(m => m.name).join(' y ');
  const tapas = (await all(c, 'SELECT id, name, kind FROM tapas WHERE contest_id=$1 ORDER BY id', [k.id]))
    .map(t => ({ ...t, cooks: cooks(t.id) })).filter(t => t.cooks);

  out.contest = { code: k.code, name: k.name, owner: k.owner_name, max: k.max_people, guests: k.guests || !out.google, phase: k.phase, count: inside.length };
  out.tapas = tapas;
  if (!me) return out;
  const owner = k.owner_id === user.id;
  out.me = { name: me.name, accepted: me.accepted, tapa: me.tapa_id, owner };
  if (!me.accepted) return out;

  const votes = await all(c, 'SELECT * FROM votes WHERE member_id=$1', [me.id]);
  out.tapas = tapas.map(t => {
    const v = votes.find(v => v.tapa_id === t.id);
    return { ...t, vote: v ? [v.sabor, v.presentacion, v.originalidad] : null };
  });
  if (k.phase === 'closed') {
    // Las notas no salen del servidor hasta que se revelan, tampoco para quien organiza.
    const g = await ranking(c, k, tapas);
    const top = Math.min(3, g.length), shown = Math.min(k.shown, top);
    Object.assign(out, { top, shown, podium: g.slice(top - shown, top), ranking: top && shown === top ? g : null });
  }
  if (owner) {
    const ids = tapas.map(t => t.id);
    const done = await all(c, 'SELECT member_id, count(*)::int n FROM votes WHERE tapa_id=ANY($1) GROUP BY member_id', [ids]);
    const every = await all(c, 'SELECT id, name FROM tapas WHERE contest_id=$1', [k.id]);
    out.people = members.map(m => ({
      id: m.id, name: m.name, accepted: m.accepted, owner: m.user_id === k.owner_id, email: m.email,
      tapa: every.find(t => t.id === m.tapa_id)?.name || null,
      done: done.find(d => d.member_id === m.id)?.n || 0, of: ids.length - (ids.includes(m.tapa_id) ? 1 : 0),
    }));
  }
  return out;
}

async function addMember(c, contestId, user, body, accepted) {
  const name = clean(body.name, 30, 'Escribe tu nombre (máximo 30 letras).');
  if (await one(c, 'SELECT 1 FROM members WHERE contest_id=$1 AND lower(name)=lower($2)', [contestId, name])) fail('Ya hay alguien con ese nombre. Añade tu apellido o un apodo.', 409);
  let tapa = null;
  if (body.mode === 'new') {
    const tn = clean(body.tapa, 40, 'Escribe el nombre de tu tapa (máximo 40 letras).');
    if (!KINDS.includes(body.kind)) fail('Elige cómo se verá tu tapa.');
    tapa = (await one(c, 'INSERT INTO tapas (contest_id,name,kind) VALUES ($1,$2,$3) RETURNING id', [contestId, tn, body.kind])).id;
  } else if (Number.isInteger(body.mode)) {
    tapa = (await one(c, 'SELECT t.id FROM tapas t JOIN members m ON m.tapa_id=t.id AND m.accepted WHERE t.id=$1 AND t.contest_id=$2', [body.mode, contestId]))?.id ?? fail('Esa tapa ya no está en el concurso.');
  }
  await c.query('INSERT INTO members (contest_id,user_id,name,accepted,tapa_id) VALUES ($1,$2,$3,$4,$5)', [contestId, user.id, name, accepted, tapa]);
}

async function removeMember(c, k, id) {
  await c.query('DELETE FROM members WHERE id=$1', [id]);
  await c.query('DELETE FROM tapas t WHERE contest_id=$1 AND NOT EXISTS (SELECT 1 FROM members m WHERE m.tapa_id=t.id)', [k.id]);
}

async function create(c, user, b) {
  const name = clean(b.contest, 40, 'Ponle nombre al concurso (máximo 40 letras).');
  if (!Number.isInteger(b.max) || b.max < 2 || b.max > 60) fail('El máximo tiene que estar entre 2 y 60 personas.');
  let k;
  while (!k) {
    const code = Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    k = await one(c, 'INSERT INTO contests (code,name,owner_id,max_people,guests) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (code) DO NOTHING RETURNING *', [code, name, user.id, b.max, b.guests === true]);
  }
  await addMember(c, k.id, user, b, true);
  return k.code;
}

async function vote(c, k, me, b) {
  if (!me?.accepted) fail('Todavía no te han aceptado.', 403);
  if (k.phase !== 'vote') fail(k.phase === 'closed' ? 'La votación está cerrada.' : 'La votación aún no está abierta.', 403);
  const id = b.tapa;
  if (!Number.isInteger(id) || !await one(c, 'SELECT 1 FROM tapas t JOIN members m ON m.tapa_id=t.id AND m.accepted WHERE t.id=$1 AND t.contest_id=$2', [id, k.id])) fail('Esa tapa ya no está en el concurso.', 404);
  if (id === me.tapa_id) fail('No puedes votar tu propia tapa.', 403);
  const s = b.s;
  if (!Array.isArray(s) || s.length !== 3 || !s.every(n => Number.isInteger(n) && n >= 1 && n <= 5)) fail('Las notas van del 1 al 5.');
  await c.query(`INSERT INTO votes VALUES ($1,$2,$3,$4,$5) ON CONFLICT (member_id,tapa_id)
    DO UPDATE SET sabor=excluded.sabor, presentacion=excluded.presentacion, originalidad=excluded.originalidad`, [me.id, id, ...s]);
}

async function admin(c, k, user, b) {
  if (k.owner_id !== user.id) fail('Solo puede hacerlo quien organiza.', 403);
  const phase = p => c.query('UPDATE contests SET phase=$2, shown=0 WHERE id=$1', [k.id, p]);
  const target = async () => (Number.isInteger(b.id) && await one(c, 'SELECT * FROM members WHERE id=$1 AND contest_id=$2 AND user_id<>$3', [b.id, k.id, k.owner_id])) || fail('Esa persona ya no está en la lista.', 404);
  switch (b.do) {
    case 'accept': {
      const m = await target();
      if (k.phase === 'closed') fail('La votación está cerrada.', 403);
      const { n } = await one(c, 'SELECT count(*)::int n FROM members WHERE contest_id=$1 AND accepted', [k.id]);
      if (!m.accepted && n >= k.max_people) fail(`Ya sois ${k.max_people}, el máximo del concurso.`, 409);
      await c.query('UPDATE members SET accepted=true WHERE id=$1', [m.id]);
      return;
    }
    case 'remove': {
      const m = await target();
      if (k.phase === 'closed' && m.accepted) fail('Con la votación cerrada ya no se puede quitar a nadie.', 403);
      return removeMember(c, k, m.id);
    }
    case 'max': {
      const { n } = await one(c, 'SELECT count(*)::int n FROM members WHERE contest_id=$1 AND accepted', [k.id]);
      if (!Number.isInteger(b.max) || b.max < Math.max(2, n) || b.max > 60) fail(`El máximo tiene que estar entre ${Math.max(2, n)} y 60.`);
      return c.query('UPDATE contests SET max_people=$2 WHERE id=$1', [k.id, b.max]);
    }
    case 'vote': return k.phase === 'join' ? phase('vote') : undefined;
    case 'close': return k.phase === 'vote' ? phase('closed') : undefined;
    case 'reopen':
      if (k.phase !== 'closed') return;
      if (k.shown) fail('Ya se ha revelado parte del podio, así que no se puede reabrir.', 403);
      return phase('vote');
    case 'reveal':
      if (k.phase === 'closed' && b.from === k.shown) await c.query('UPDATE contests SET shown=LEAST(3,shown+1) WHERE id=$1', [k.id]);
      return;
    default: fail('Acción desconocida.', 400);
  }
}

async function handle(req) {
  const q = new URL(req.url).searchParams;
  const a = q.get('a');
  let code = (q.get('c') || '').toUpperCase();
  try {
    let body = null;
    if (req.method === 'POST') {
      // Exigir JSON impide que un formulario de otra web dispare acciones.
      if (!(req.headers.get('content-type') || '').startsWith('application/json')) fail('Petición no válida.', 415);
      body = await req.json().catch(() => null);
      if (!body || typeof body !== 'object') fail('Petición no válida.', 400);
    } else if (a !== 'state') fail('Petición no válida.', 405);

    const cookies = [];
    const out = await tx(async c => {
      let user = await currentUser(req, c);
      if (body) {
        if (a === 'logout') { cookies.push(await endSession(req, c)); return state(c, null, code); }
        const guest = async () => {
          const u = await one(c, "INSERT INTO users (name) VALUES ('') RETURNING *");
          cookies.push(await startSession(req, c, u.id));
          return u;
        };
        if (a === 'create') {
          if (googleOn() && !user?.google_sub) fail('Entra con Google para crear un concurso.', 401);
          user ??= await guest();
          code = await create(c, user, body);
        } else {
          // El bloqueo ordena entradas, votos y cierre para que no se pisen.
          const k = await one(c, 'SELECT * FROM contests WHERE code=$1 FOR UPDATE', [code]) || fail('Ese concurso no existe.', 404);
          if (a === 'join') {
            if (k.phase === 'closed') fail('La votación ya está cerrada.', 403);
            if (googleOn() && !k.guests && !user?.google_sub) fail('Entra con Google para participar.', 401);
            if (user && await one(c, 'SELECT 1 FROM members WHERE contest_id=$1 AND user_id=$2', [k.id, user.id])) fail('Ya estás en este concurso.', 409);
            const n = await one(c, 'SELECT count(*) FILTER (WHERE accepted)::int inside, count(*) FILTER (WHERE NOT accepted)::int waiting FROM members WHERE contest_id=$1', [k.id]);
            if (n.inside >= k.max_people) fail('El concurso está completo.', 409);
            if (n.waiting >= 60) fail('Hay demasiadas solicitudes en espera.', 429);
            user ??= await guest();
            await addMember(c, k.id, user, body, false);
          } else {
            if (!user) fail('Tu sesión ha caducado. Vuelve a entrar.', 401);
            const me = await one(c, 'SELECT * FROM members WHERE contest_id=$1 AND user_id=$2', [k.id, user.id]);
            if (a === 'vote') await vote(c, k, me, body);
            else if (a === 'admin') await admin(c, k, user, body);
            else if (a === 'cancel') { if (me && !me.accepted) await removeMember(c, k, me.id); }
            else fail('No existe.', 404);
          }
        }
      }
      return state(c, user, code);
    });
    return json(out, 200, cookies);
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Ha fallado el servidor. Inténtalo otra vez.' }, 500);
  }
}

export const GET = handle;
export const POST = handle;
