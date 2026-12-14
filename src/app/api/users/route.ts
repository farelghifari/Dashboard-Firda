import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db/pool';
import { hashPassword } from '@/lib/auth/password';
import { AuthorizationError, handleApiError, requirePermission } from '@/lib/permissions/rbac';
import { createUserSchema } from '@/lib/validations/schemas';
import { recordAuditLog } from '@/services/audit.service';

export async function GET() {
  try {
    await requirePermission('users.manage');
    const { rows } = await query<{
      id: string;
      employee_id: string;
      username: string;
      email: string;
      full_name: string;
      title: string | null;
      role_code: string;
      role_name: string;
      area_id: string | null;
      area_name: string | null;
      branch_id: string | null;
      branch_name: string | null;
      is_active: boolean;
      last_login_at: string | null;
    }>(
      `SELECT u.id, u.employee_id, u.username, u.email, u.full_name, u.title,
              r.code AS role_code, r.name AS role_name,
              u.area_id, a.name AS area_name, u.branch_id, b.name AS branch_name,
              u.is_active, u.last_login_at::text
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN areas a ON a.id = u.area_id
       LEFT JOIN branches b ON b.id = u.branch_id
       WHERE u.deleted_at IS NULL
       ORDER BY r.hierarchy_level, a.name NULLS FIRST, u.full_name`
    );
    return NextResponse.json({ users: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requirePermission('users.manage');
    const parsed = createUserSchema.parse(await req.json());

    const role = await queryOne<{ id: string }>(`SELECT id FROM roles WHERE code = $1`, [parsed.roleCode]);
    if (!role) throw new AuthorizationError('Invalid role code.', 400);

    const reg = await queryOne<{ id: string }>(`SELECT id FROM regions WHERE code = 'REG-07'`);
    if (!reg) throw new AuthorizationError('Default region not found.', 500);

    const pwHash = hashPassword(parsed.password);
    const created = await queryOne<{ id: string }>(
      `INSERT INTO users (
          employee_id, username, email, full_name, title, password_hash,
          role_id, region_id, area_id, branch_id
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING id`,
      [
        parsed.employeeId,
        parsed.username,
        parsed.email,
        parsed.fullName,
        parsed.title ?? null,
        pwHash,
        role.id,
        reg.id,
        parsed.roleCode === 'SUPER_ADMIN' ? null : parsed.areaId ?? null,
        parsed.roleCode === 'BRANCH_USER' ? parsed.branchId ?? null : null,
      ]
    );

    await recordAuditLog({
      actor,
      action: 'USER_CREATED',
      entityType: 'USER',
      entityId: created?.id ?? null,
      status: 'SUCCESS',
      metadata: { username: parsed.username, roleCode: parsed.roleCode },
    });

    return NextResponse.json({ id: created?.id }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
