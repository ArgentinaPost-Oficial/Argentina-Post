import { Pool, type PoolClient, type QueryResultRow } from "pg";
const shared = globalThis as typeof globalThis & { argentinaPostPool?: Pool };
export const pool = (shared.argentinaPostPool ||= new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
}));
export async function rows<T extends QueryResultRow = any>(
  sql: string,
  args: unknown[] = [],
) {
  return (await pool.query<T>(sql, args)).rows;
}
export async function tx<T>(fn: (client: PoolClient) => Promise<T>) {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const value = await fn(c);
    await c.query("COMMIT");
    return value;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
