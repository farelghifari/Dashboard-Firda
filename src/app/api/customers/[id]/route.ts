import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/permissions/rbac';
import { getCustomerProfile360 } from '@/services/customer.service';
import { recordAuditLog } from '@/services/audit.service';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('customers.read');
    const { id } = await context.params;
    const unmask = req.nextUrl.searchParams.get('unmask') === 'true';

    const profile = await getCustomerProfile360(user, id, unmask);

    if (unmask && profile.customer.isContactUnmasked) {
      await recordAuditLog({
        actor: user,
        action: 'CUSTOMER_CONTACT_UNMASKED',
        entityType: 'CUSTOMER',
        entityId: id,
        areaId: profile.customer.areaId,
        status: 'SUCCESS',
        metadata: { cif: profile.customer.cif },
      });
    }

    return NextResponse.json(profile);
  } catch (err) {
    return handleApiError(err);
  }
}
