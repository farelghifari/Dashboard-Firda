import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';

const globalForDb = globalThis as unknown as {
  pgPool?: Pool;
  pgliteInstance?: PGlite;
  pgliteInitPromise?: Promise<PGlite>;
};

function isEmbeddedMode(): boolean {
  const url = process.env.DATABASE_URL ?? '';
  return url.startsWith('pglite://') || process.env.USE_EMBEDDED_PG === 'true';
}

async function initEmbeddedPglite(): Promise<PGlite> {
  if (globalForDb.pgliteInstance) return globalForDb.pgliteInstance;
  if (globalForDb.pgliteInitPromise) return globalForDb.pgliteInitPromise;

  globalForDb.pgliteInitPromise = (async () => {
    const url = process.env.DATABASE_URL ?? 'pglite://./.pgdata';
    const rawPath = url.startsWith('pglite://') ? url.slice('pglite://'.length) : './.pgdata';
    const dataDir = path.resolve(process.cwd(), rawPath);
    fs.mkdirSync(dataDir, { recursive: true });

    const db = new PGlite(dataDir);
    await db.waitReady;

    // Auto-initialize raw SQL schema & seeds on fresh embedded database
    const check = await db.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = 'users'
       ) AS exists`
    );

    if (!check.rows[0]?.exists) {
      const rootDir = process.cwd();
      const schemaDir = path.join(rootDir, 'database', 'schema');
      const schemaFiles = fs
        .readdirSync(schemaDir)
        .filter((f) => f.endsWith('.sql'))
        .sort();

      for (const f of schemaFiles) {
        const sql = fs.readFileSync(path.join(schemaDir, f), 'utf8');
        await db.exec(sql);
      }

      await db.exec(
        fs.readFileSync(path.join(rootDir, 'database', 'migrations', '001_initial_schema.sql'), 'utf8')
      );
      await db.exec(
        fs.readFileSync(path.join(rootDir, 'database', 'seeds', 'seed_organizational_structure.sql'), 'utf8')
      );

      if (process.env.ALLOW_DEV_SEED === 'true' && process.env.NODE_ENV !== 'production') {
        await db.exec(
          fs.readFileSync(path.join(rootDir, 'database', 'seeds', 'seed_development_users.sql'), 'utf8')
        );
        await db.exec(
          fs.readFileSync(path.join(rootDir, 'database', 'seeds', 'seed_demo_data.sql'), 'utf8')
        );
      }
    }

    globalForDb.pgliteInstance = db;
    return db;
  })();

  return globalForDb.pgliteInitPromise;
}

export function getPool(): Pool {
  if (!globalForDb.pgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL environment variable is not configured.');
    }
    globalForDb.pgPool = new Pool({
      connectionString,
      max: Number(process.env.PG_POOL_MAX ?? 15),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
  }
  return globalForDb.pgPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  if (isEmbeddedMode()) {
    const db = await initEmbeddedPglite();
    const res = await db.query<T>(text, params);
    return {
      rows: res.rows,
      rowCount: res.affectedRows ?? res.rows.length,
      command: '',
      oid: 0,
      fields: [],
    };
  }
  return getPool().query<T>(text, params);
}

export async function queryOne<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T | null> {
  const res = await query<T>(text, params);
  return res.rows[0] ?? null;
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  if (isEmbeddedMode()) {
    const db = await initEmbeddedPglite();
    return db.transaction(async (tx) => {
      const compatClient = {
        query: async (sql: string, params?: unknown[]) => {
          const res = await tx.query(sql, params);
          return {
            rows: res.rows,
            rowCount: res.affectedRows ?? res.rows.length,
            command: '',
            oid: 0,
            fields: [],
          };
        },
      } as unknown as PoolClient;
      return fn(compatClient);
    });
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
