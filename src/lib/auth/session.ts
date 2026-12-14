import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { query, queryOne } from '@/lib/db/pool';
import type { RoleCode, SessionUser } from '@/types/domain';

const COOKIE_NAME = process.env.AUTH_COOKIE_NAME || 'mandiri_cc_session';

function getSessionSecret(): string {
  const secret = process.env.AUTH_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('AUTH_SESSION_SECRET must be at least 32 characters in production.');
    }
    return 'dev-only-fallback-secret-change-in-env-local-32chars';
  }
  return secret;
}

function signToken(rawToken: string): string {
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(rawToken)
    .digest('hex');
  return `${rawToken}.${sig}`;
}

function verifySignedToken(signedValue: string): string | null {
  const dot = signedValue.lastIndexOf('.');
  if (dot <= 0) return null;
  const rawToken = signedValue.slice(0, dot);
  const providedSig = signedValue.slice(dot + 1);
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(rawToken)
    .digest('hex');

  try {
    const a = Buffer.from(providedSig, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    if (a.length !== b.length) return null;
    return crypto.timingSafeEqual(a, b) ? rawToken : null;
  } catch {
    return null;
  }
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function createSession(
  userId: string,
  ipAddress: string | null,
  userAgent: string | null
): Promise<{ cookieValue: string; expiresAt: Date }> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const ttlHours = Number(process.env.AUTH_SESSION_TTL_HOURS ?? 12);
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

  await query(
    `INSERT INTO user_sessions (user_id, token_hash, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, tokenHash, ipAddress, userAgent, expiresAt.toISOString()]
  );

  await query(`UPDATE users SET last_login_at = NOW() WHERE id = $1`, [userId]);

  return { cookieValue: signToken(rawToken), expiresAt };
}

export async function revokeCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const signed = cookieStore.get(COOKIE_NAME)?.value;
  if (!signed) return;
  const rawToken = verifySignedToken(signed);
  if (rawToken) {
    const tokenHash = hashSessionToken(rawToken);
    await query(
      `UPDATE user_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
      [tokenHash]
    );
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const signed = cookieStore.get(COOKIE_NAME)?.value;
  if (!signed) return null;

  const rawToken = verifySignedToken(signed);
  if (!rawToken) return null;

  const tokenHash = hashSessionToken(rawToken);

  interface UserRow {
    id: string;
    employee_id: string;
    username: string;
    email: string;
    full_name: string;
    title: string | null;
    role_code: RoleCode;
    role_name: string;
    region_id: string;
    region_name: string;
    area_id: string | null;
    area_code: string | null;
    area_name: string | null;
    branch_id: string | null;
    branch_code: string | null;
    branch_name: string | null;
    permissions: string[];
  }

  const row = await queryOne<UserRow>(
    `SELECT
        u.id,
        u.employee_id,
        u.username,
        u.email,
        u.full_name,
        u.title,
        r.code AS role_code,
        r.name AS role_name,
        reg.id AS region_id,
        reg.name AS region_name,
        a.id AS area_id,
        a.code AS area_code,
        a.name AS area_name,
        b.id AS branch_id,
        b.code AS branch_code,
        b.name AS branch_name,
        COALESCE(
          (SELECT array_agg(p.code ORDER BY p.code)
           FROM role_permissions rp
           JOIN permissions p ON p.id = rp.permission_id
           WHERE rp.role_id = r.id),
          ARRAY[]::TEXT[]
        ) AS permissions
     FROM user_sessions s
     JOIN users u ON u.id = s.user_id
     JOIN roles r ON r.id = u.role_id
     JOIN regions reg ON reg.id = u.region_id
     LEFT JOIN areas a ON a.id = u.area_id
     LEFT JOIN branches b ON b.id = u.branch_id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
       AND u.is_active = TRUE
       AND u.deleted_at IS NULL`,
    [tokenHash]
  );

  if (!row) return null;

  return {
    id: row.id,
    employeeId: row.employee_id,
    username: row.username,
    email: row.email,
    fullName: row.full_name,
    title: row.title,
    roleCode: row.role_code,
    roleName: row.role_name,
    regionId: row.region_id,
    regionName: row.region_name,
    areaId: row.area_id,
    areaCode: row.area_code,
    areaName: row.area_name,
    branchId: row.branch_id,
    branchCode: row.branch_code,
    branchName: row.branch_name,
    permissions: row.permissions,
  };
}

export function getSessionCookieName(): string {
  return COOKIE_NAME;
}
