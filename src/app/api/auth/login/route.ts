import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db/pool';
import { verifyPassword } from '@/lib/auth/password';
import { createSession, getSessionCookieName } from '@/lib/auth/session';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { loginSchema } from '@/lib/validations/schemas';
import { recordAuditLog } from '@/services/audit.service';

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const rl = checkRateLimit(`login:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many login attempts. Please wait 60 seconds.' },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = loginSchema.parse(body);

    const userRow = await queryOne<{
      id: string;
      username: string;
      password_hash: string;
      is_active: boolean;
      role_code: string;
      area_id: string | null;
      branch_id: string | null;
    }>(
      `SELECT u.id, u.username, u.password_hash, u.is_active, r.code AS role_code, u.area_id, u.branch_id
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE LOWER(u.username) = LOWER($1) AND u.deleted_at IS NULL`,
      [parsed.username]
    );

    if (!userRow || !userRow.is_active || !verifyPassword(parsed.password, userRow.password_hash)) {
      await recordAuditLog({
        actorUsername: parsed.username,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'USER_SESSION',
        status: 'DENIED',
        ipAddress: ip,
      });
      return NextResponse.json({ error: 'Invalid username or password.' }, { status: 401 });
    }

    const { cookieValue, expiresAt } = await createSession(
      userRow.id,
      ip,
      req.headers.get('user-agent')
    );

    await recordAuditLog({
      actorUsername: userRow.username,
      actorRole: userRow.role_code,
      action: 'AUTH_LOGIN_SUCCESS',
      entityType: 'USER_SESSION',
      entityId: userRow.id,
      areaId: userRow.area_id,
      branchId: userRow.branch_id,
      status: 'SUCCESS',
      ipAddress: ip,
    });

    const isHttps =
      req.nextUrl.protocol === 'https:' ||
      req.headers.get('x-forwarded-proto') === 'https';

    const res = NextResponse.json({ ok: true, username: userRow.username, roleCode: userRow.role_code });
    res.cookies.set(getSessionCookieName(), cookieValue, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      expires: expiresAt,
    });
    return res;
  } catch (err) {
    if (err instanceof Error && err.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid login payload.' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Authentication failed.' }, { status: 500 });
  }
}
