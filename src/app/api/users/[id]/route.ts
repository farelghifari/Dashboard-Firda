import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { query } from '@/lib/db/pool';
import { handleApiError, requirePermission } from '@/lib/permissions/rbac';
import { recordAuditLog } from '@/services/audit.service';

const patchUserSchema = z.object({
  isActive: z.boolean().optional(),
  areaId: z.string().uuid().nullable().optional(),
  branchId: z.string().uuid().nullable().optional(),
  title: z.string().max(120).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requirePermission('users.manage');
    const { id } = await context.params;
    const parsed = patchUserSchema.parse(await req.json());

    await query(
      `UPDATE users SET
          is_active = COALESCE($2, is_active),
          area_id = COALESCE($3, area_id),
          branch_id = COALESCE($4, branch_id),
          title = COALESCE($5, title)
       WHERE id = $1 AND deleted_at IS NULL`,
      [id, parsed.isActive ?? null, parsed.areaId ?? null, parsed.branchId ?? null, parsed.title ?? null]
    );

    await recordAuditLog({
      actor,
      action: 'USER_UPDATED',
      entityType: 'USER',
      entityId: id,
      status: 'SUCCESS',
      metadata: parsed,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
