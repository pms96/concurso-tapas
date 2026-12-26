import pg from 'pg';

const SCHEMA = `
SELECT pg_advisory_xact_lock(7412026);
CREATE TABLE IF NOT EXISTS users (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  google_sub text UNIQUE,
  email text,
  name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id int NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS contests (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  owner_id int NOT NULL REFERENCES users,
  max_people int NOT NULL CHECK (max_people BETWEEN 2 AND 60),
  guests boolean NOT NULL DEFAULT false,
  phase text NOT NULL DEFAULT 'join' CHECK (phase IN ('join','vote','closed')),
  shown int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS tapas (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  contest_id int NOT NULL REFERENCES contests ON DELETE CASCADE,
  name text NOT NULL,
  kind text NOT NULL
);
CREATE TABLE IF NOT EXISTS members (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  contest_id int NOT NULL REFERENCES contests ON DELETE CASCADE,
  user_id int NOT NULL REFERENCES users ON DELETE CASCADE,
  name text NOT NULL,
  accepted boolean NOT NULL DEFAULT false,
  tapa_id int REFERENCES tapas ON DELETE SET NULL,
  UNIQUE (contest_id, user_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS members_name ON members (contest_id, lower(name));
CREATE TABLE IF NOT EXISTS votes (
  member_id int NOT NULL REFERENCES members ON DELETE CASCADE,
  tapa_id int NOT NULL REFERENCES tapas ON DELETE CASCADE,
  sabor int NOT NULL CHECK (sabor BETWEEN 1 AND 5),
  presentacion int NOT NULL CHECK (presentacion BETWEEN 1 AND 5),
  originalidad int NOT NULL CHECK (originalidad BETWEEN 1 AND 5),
  PRIMARY KEY (member_id, tapa_id)
);`;

let pool, ready;

async function run(fn) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** Ejecuta fn en una transacción. Las tablas se crean solas la primera vez. */
export async function tx(fn) {
  if (!process.env.DATABASE_URL) throw new Error('Falta DATABASE_URL');
  if (!pool) {
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 5000 });
    pool.on('error', e => console.error('Conexión inactiva cerrada:', e.message));
  }
  ready ??= run(c => c.query(SCHEMA)).catch(e => { ready = undefined; throw e; });
  await ready;
  return run(fn);
}
