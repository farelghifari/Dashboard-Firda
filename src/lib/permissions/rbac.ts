import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth/session';
import type { SessionUser } from '@/types/domain';

export class AuthorizationError extends Error {
  status: number;
  constructor(message: string, status = 403) {
    super(message);
    this.name = 'AuthorizationError';
    this.status = status;
  }
}

export async function requireAuth(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new AuthorizationError('Authentication required.', 401);
  }
  return user;
}

export function hasPermission(user: SessionUser, permission: string): boolean {
  if (user.roleCode === 'SUPER_ADMIN') return true;
  return user.permissions.includes(permission);
}

export async function requirePermission(permission: string): Promise<SessionUser> {
  const user = await requireAuth();
  if (!hasPermission(user, permission)) {
    throw new AuthorizationError(`Missing required permission: ${permission}`, 403);
  }
  return user;
}

export interface OrgScope {
  areaId: string | null;
  branchId: string | null;
}

/**
 * Resolves the authoritative organizational scope for SQL queries.
 * NEVER trusts client-supplied areaId/branchId when the user is AREA_ADMIN or BRANCH_USER.
 * Throws 403 if an AREA_ADMIN or BRANCH_USER attempts to query outside their assigned scope.
 */
export function resolveOrgScope(
  user: SessionUser,
  requestedAreaId?: string | null,
  requestedBranchId?: string | null
): OrgScope {
  const cleanArea = requestedAreaId && requestedAreaId !== 'ALL' ? requestedAreaId : null;
  const cleanBranch = requestedBranchId && requestedBranchId !== 'ALL' ? requestedBranchId : null;

  if (user.roleCode === 'SUPER_ADMIN') {
    return { areaId: cleanArea, branchId: cleanBranch };
  }

  if (user.roleCode === 'AREA_ADMIN') {
    if (!user.areaId) {
      throw new AuthorizationError('Area Admin account has no assigned Area.', 403);
    }
    if (cleanArea && cleanArea !== user.areaId) {
      throw new AuthorizationError('Access denied: cannot access data from another Area.', 403);
    }
    return { areaId: user.areaId, branchId: cleanBranch };
  }

  // BRANCH_USER
  if (!user.areaId || !user.branchId) {
    throw new AuthorizationError('Branch User account has no assigned Branch.', 403);
  }
  if (cleanArea && cleanArea !== user.areaId) {
    throw new AuthorizationError('Access denied: cannot access data from another Area.', 403);
  }
  if (cleanBranch && cleanBranch !== user.branchId) {
    throw new AuthorizationError('Access denied: cannot access data from another Branch.', 403);
  }
  return { areaId: user.areaId, branchId: user.branchId };
}

/**
 * Verifies record-level ownership for mutations and detail views.
 */
export function assertRecordInScope(
  user: SessionUser,
  recordAreaId: string,
  recordBranchId?: string | null
): void {
  if (user.roleCode === 'SUPER_ADMIN') return;
  if (user.roleCode === 'AREA_ADMIN') {
    if (recordAreaId !== user.areaId) {
      throw new AuthorizationError('Access denied: record belongs to a different Area.', 403);
    }
    return;
  }
  if (recordAreaId !== user.areaId || (recordBranchId && recordBranchId !== user.branchId)) {
    throw new AuthorizationError('Access denied: record belongs to a different Branch.', 403);
  }
}

export function handleApiError(err: unknown) {
  if (err instanceof AuthorizationError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof Error && err.name === 'ZodError') {
    return NextResponse.json({ error: 'Validation failed', details: err }, { status: 400 });
  }
  console.error('[API Error]', err);
  return NextResponse.json(
    { error: err instanceof Error ? err.message : 'Internal server error' },
    { status: 500 }
  );
}
