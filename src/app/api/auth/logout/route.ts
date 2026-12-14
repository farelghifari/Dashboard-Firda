import { NextResponse } from 'next/server';
import { getSessionCookieName, getSessionUser, revokeCurrentSession } from '@/lib/auth/session';
import { recordAuditLog } from '@/services/audit.service';

export async function POST() {
  const user = await getSessionUser();
  await revokeCurrentSession();
  if (user) {
    await recordAuditLog({
      actor: user,
      action: 'AUTH_LOGOUT',
      entityType: 'USER_SESSION',
      entityId: user.id,
      status: 'SUCCESS',
    });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(getSessionCookieName());
  return res;
}
