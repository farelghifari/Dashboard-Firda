import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/permissions/rbac';
import { listCustomers } from '@/services/customer.service';

export async function GET(req: NextRequest) {
  try {
    const user = await requirePermission('customers.read');
    const sp = req.nextUrl.searchParams;
    const data = await listCustomers(user, {
      areaId: sp.get('areaId'),
      branchId: sp.get('branchId'),
      lifecycleStage: sp.get('lifecycleStage'),
      search: sp.get('search'),
      page: Number(sp.get('page') ?? 1),
      pageSize: Number(sp.get('pageSize') ?? 20),
    });
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
