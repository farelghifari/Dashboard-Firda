import { NextResponse } from 'next/server';
import { handleApiError, requireAuth } from '@/lib/permissions/rbac';
import { getScopedReferenceData } from '@/services/reference.service';

export async function GET() {
  try {
    const user = await requireAuth();
    const data = await getScopedReferenceData(user);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
