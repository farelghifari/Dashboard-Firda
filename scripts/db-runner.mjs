#!/usr/bin/env node
/**
 * Raw SQL Runner for PostgreSQL (supports both external postgresql:// and embedded pglite://).
 *   node scripts/db-runner.mjs init     -> schema/001..015 + migrations + seeds
 *   node scripts/db-runner.mjs migrate  -> schema/001..015 + tracked migrations/
 *   node scripts/db-runner.mjs seed     -> seeds/seed_organizational_structure + dev seeds (if enabled)
 *   node scripts/db-runner.mjs reset    -> runs down rollback (dev only!) then init
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadEnv() {
  for (const file of ['.env.local', '.env']) {
    const p = path.join(rootDir, file);
    if (fs.existsSync(p)) {
      const lines = fs.readFileSync(p, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eq = trimmed.indexOf('=');
        if (eq === -1) continue;
        const key = trimmed.slice(0, eq).trim();
        let val = trimmed.slice(eq + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!(key in process.env)) {
          process.env[key] = val;
        }
      }
    }
  }
}

loadEnv();

const command = process.argv[2] || 'init';
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('ERROR: DATABASE_URL is not set.');
  process.exit(1);
}

const isPglite = databaseUrl.startsWith('pglite://');

async function createRunner() {
  if (isPglite) {
    const rawPath = databaseUrl.slice('pglite://'.length) || './.pgdata';
    const dataDir = path.resolve(rootDir, rawPath);
    fs.mkdirSync(dataDir, { recursive: true });
    const db = new PGlite(dataDir);
    await db.waitReady;
    return {
      execSql: (sql) => db.exec(sql),
      query: (sql, params) => db.query(sql, params),
      close: () => db.close(),
    };
  }

  const pool = new pg.Pool({ connectionString: databaseUrl });
  const client = await pool.connect();
  return {
    execSql: (sql) => client.query(sql),
    query: (sql, params) => client.query(sql, params),
    close: async () => {
      client.release();
      await pool.end();
    },
  };
}

async function executeSqlFile(runner, relativePath) {
  const fullPath = path.join(rootDir, relativePath);
  const sql = fs.readFileSync(fullPath, 'utf8');
  console.log(`-> Executing ${relativePath}`);
  await runner.execSql(sql);
}

async function applySchemaFiles(runner) {
  const schemaDir = path.join(rootDir, 'database', 'schema');
  const files = fs
    .readdirSync(schemaDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const f of files) {
    await executeSqlFile(runner, path.join('database', 'schema', f));
  }
}

async function applyMigrations(runner) {
  const migDir = path.join(rootDir, 'database', 'migrations');
  const files = fs
    .readdirSync(migDir)
    .filter((f) => f.endsWith('.sql') && !f.endsWith('.down.sql'))
    .sort();

  for (const f of files) {
    const version = f.split('_')[0];
    const fullPath = path.join(migDir, f);
    const content = fs.readFileSync(fullPath, 'utf8');
    const checksum = crypto.createHash('sha256').update(content).digest('hex');

    const { rows } = await runner.query(
      'SELECT version FROM schema_migrations WHERE version = $1',
      [version]
    );
    if (rows.length > 0) {
      console.log(`-> Migration ${f} already applied.`);
      continue;
    }

    console.log(`-> Applying migration ${f}`);
    await runner.execSql(content);
    await runner.query(
      `INSERT INTO schema_migrations (version, name, checksum)
       VALUES ($1, $2, $3)
       ON CONFLICT (version) DO NOTHING`,
      [version, f.replace(/\.sql$/, ''), checksum]
    );
  }
}

async function applySeeds(runner) {
  await executeSqlFile(runner, 'database/seeds/seed_organizational_structure.sql');
  const allowDev = process.env.ALLOW_DEV_SEED === 'true' && process.env.NODE_ENV !== 'production';
  if (allowDev) {
    await executeSqlFile(runner, 'database/seeds/seed_development_users.sql');
    await executeSqlFile(runner, 'database/seeds/seed_demo_data.sql');
  } else {
    console.log('-> Skipping development seeds (ALLOW_DEV_SEED != true or production mode).');
  }
}

async function main() {
  const runner = await createRunner();
  try {
    await runner.execSql('BEGIN');
    if (command === 'reset') {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Refusing to reset database in production mode.');
      }
      await executeSqlFile(runner, 'database/migrations/001_initial_schema.down.sql');
      await applySchemaFiles(runner);
      await applyMigrations(runner);
      await applySeeds(runner);
    } else if (command === 'migrate') {
      await applySchemaFiles(runner);
      await applyMigrations(runner);
    } else if (command === 'seed') {
      await applySeeds(runner);
    } else if (command === 'init') {
      await applySchemaFiles(runner);
      await applyMigrations(runner);
      await applySeeds(runner);
    } else {
      throw new Error(`Unknown command: ${command}`);
    }
    await runner.execSql('COMMIT');
    console.log(`SUCCESS: Database command "${command}" completed.`);
  } catch (err) {
    await runner.execSql('ROLLBACK').catch(() => {});
    console.error(`FAILED: ${err.message}`);
    process.exitCode = 1;
  } finally {
    await runner.close();
  }
}

main();
