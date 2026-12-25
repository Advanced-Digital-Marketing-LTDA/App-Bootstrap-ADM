import { env } from '$env/dynamic/private';
import { Pool } from 'pg';

let pool: Pool | undefined;

/** Returns the shared Postgres pool. It opens on first use, so builds and pages without data need no database. */
export function db() {
  if (pool) return pool;
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required to use the database');
  const created = new Pool({ connectionString: env.DATABASE_URL });
  // Without a listener, a lost idle connection would stop the server.
  created.on('error', console.error);
  process.once('sveltekit:shutdown', () => created.end());
  pool = created;
  return pool;
}
