import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/permissions/rbac';
import {
  getTransactionDashboardData,
  listCreditCards,
  listRecentTransactions,
} from '@/services/transaction.service';

export async function GET(req: NextRequest) {
  try {
    const user = await requirePermission('cards.read');
    const sp = req.nextUrl.searchParams;
    const period = sp.get('period') ?? '2026-12';
    const areaId = sp.get('areaId');
    const branchId = sp.get('branchId');
    const streamId = sp.get('streamId');
    const status = sp.get('status');
    const filterPreset = sp.get('filter');
    const search = sp.get('search');
    const cardId = sp.get('cardId');
    const page = Number(sp.get('page') ?? 1);
    const pageSize = Number(sp.get('pageSize') ?? 20);

    const [analytics, cards, transactions] = await Promise.all([
      getTransactionDashboardData(user, { period, areaId, branchId, streamId }),
      listCreditCards(user, { period, areaId, branchId, status, filterPreset, search, page, pageSize }),
      listRecentTransactions(user, { period, areaId, cardId, limit: 40 }),
    ]);

    return NextResponse.json({ analytics, cards, transactions });
  } catch (err) {
    return handleApiError(err);
  }
}
