import React from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { getScopedReferenceData } from '@/services/reference.service';
import { ControlTowerProvider } from '@/components/dashboard/control-tower-provider';
import { AppShell } from '@/components/dashboard/app-shell';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }

  const reference = await getScopedReferenceData(user);

  return (
    <ControlTowerProvider user={user} reference={reference}>
      <AppShell>{children}</AppShell>
    </ControlTowerProvider>
  );
}
