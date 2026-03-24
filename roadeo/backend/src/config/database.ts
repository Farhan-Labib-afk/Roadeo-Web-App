import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { env } from './env.js';

const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

// Log connection pool errors so they don't crash the process silently
pool.on('error', (err) => {
  console.error('[database] Unexpected pool error:', err.message);
});

export const db = drizzle(pool);
export { pool };

/**
 * Test the database connection. Returns true if reachable, false otherwise.
 * Used by the health endpoint and startup checks.
 */
export async function testConnection(): Promise<boolean> {
  try {
    const client = await pool.connect();
    await client.query('SELECT 1');
    client.release();
    return true;
  } catch {
    return false;
  }
}
