import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(import.meta.dirname, '..');

test('All 15 raw SQL schema files and database.sql exist', () => {
  const expected = [
    '001_extensions.sql',
    '002_organizational_structure.sql',
    '003_users_roles_permissions.sql',
    '004_customers.sql',
    '005_acquisition_streams.sql',
    '006_leads.sql',
    '007_follow_up_activities.sql',
    '008_applications.sql',
    '009_credit_cards.sql',
    '010_card_lifecycle_events.sql',
    '011_transactions.sql',
    '012_targets.sql',
    '013_forecasting.sql',
    '014_import_batches.sql',
    '015_audit_logs.sql',
  ];
  for (const file of expected) {
    assert.equal(fs.existsSync(path.join(root, 'database/schema', file)), true, `Missing ${file}`);
  }
  assert.equal(fs.existsSync(path.join(root, 'database/database.sql')), true);
  assert.equal(fs.existsSync(path.join(root, 'database/seeds/seed_organizational_structure.sql')), true);
  assert.equal(fs.existsSync(path.join(root, 'database/seeds/seed_demo_data.sql')), true);
  assert.equal(fs.existsSync(path.join(root, 'database/seeds/seed_development_users.sql')), true);
});

test('Seeded dev password hashes verify cleanly with scrypt', () => {
  const seedSql = fs.readFileSync(
    path.join(root, 'database/seeds/seed_development_users.sql'),
    'utf8'
  );
  const matches = [...seedSql.matchAll(/scrypt\$([a-f0-9]+)\$([a-f0-9]+)/g)];
  assert.ok(matches.length >= 11, 'Expected at least 11 scrypt hashes in dev seed');

  matches.forEach(([, salt, expectedHex], idx) => {
    const pw = idx === 0 ? 'admin' : 'MandiriCC#2026!';
    const derived = crypto.scryptSync(pw, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    assert.equal(crypto.timingSafeEqual(derived, expected), true);
  });
});

test('No ORM schema files (Prisma / Drizzle) exist', () => {
  assert.equal(fs.existsSync(path.join(root, 'prisma/schema.prisma')), false);
  assert.equal(fs.existsSync(path.join(root, 'drizzle.config.ts')), false);
});
