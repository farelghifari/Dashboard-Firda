import { NextResponse } from 'next/server';
import { queryOne } from '@/lib/db/pool';

export async function GET() {
  try {
    const dbCheck = await queryOne<{ now: string }>('SELECT NOW()::text AS now');
    return NextResponse.json({
      status: 'ok',
      service: 'mandiri-cc-control-tower',
      database: 'connected',
      timestamp: dbCheck?.now ?? new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: 'degraded',
        service: 'mandiri-cc-control-tower',
        database: 'disconnected',
        error: err instanceof Error ? err.message : 'Database connection error',
      },
      { status: 503 }
    );
  }
}
