'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Bell,
  Building2,
  CreditCard,
  FileSpreadsheet,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  PhoneCall,
  Settings,
  ShieldCheck,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { useControlTower } from '@/components/dashboard/control-tower-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Overview', href: '/overview', icon: LayoutDashboard },
  { label: 'Acquisition Dashboard', href: '/acquisition', icon: TrendingUp, permission: 'leads.read' },
  { label: 'Incoming', href: '/incoming', icon: Inbox, permission: 'leads.read' },
  { label: 'Transaction Monitoring', href: '/transactions', icon: CreditCard, permission: 'cards.read' },
  { label: 'Customer Database', href: '/customers', icon: Building2, permission: 'customers.read' },
  { label: 'Follow-up Management', href: '/follow-ups', icon: PhoneCall, permission: 'leads.read' },
  { label: 'Forecasting & Analytics', href: '/forecasting', icon: BarChart3, permission: 'forecasting.read' },
  { label: 'Reports & Import', href: '/reports', icon: FileSpreadsheet, permission: 'reports.export' },
  { label: 'User Management', href: '/users', icon: Users, permission: 'users.manage' },
  { label: 'Settings', href: '/settings', icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, reference, period, setPeriod, areaId, setAreaId } = useControlTower();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<
    { id: string; severity: string; title: string; message: string; action_url: string | null }[]
  >([]);

  useEffect(() => {
    fetch('/api/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.notifications) setNotifications(data.notifications);
      })
      .catch(() => {});
  }, []);

  const visibleNav = NAV_ITEMS.filter(
    (item) =>
      !item.permission ||
      user.roleCode === 'SUPER_ADMIN' ||
      user.permissions.includes(item.permission)
  );

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  return (
    <div className="flex min-h-screen bg-slate-50/80">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200">
          <div className="h-9 w-9 rounded-lg bg-mandiri-navy flex items-center justify-center text-white font-display font-bold text-sm shadow-sm">
            BM
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-mandiri-navy truncate">
              Bank Mandiri
            </div>
            <div className="text-[11px] font-medium text-slate-500 truncate">
              CC Control Tower · Reg VII
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNav.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-mandiri-tint text-mandiri-navy border-l-2 border-mandiri-gold'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-mandiri-navy' : 'text-slate-400')} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 bg-slate-50/70">
          <div className="flex items-center gap-2 px-2 py-1.5">
            <ShieldCheck className="h-4 w-4 text-mandiri-blue shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800 truncate">{user.fullName}</p>
              <p className="text-[11px] text-slate-500 truncate">
                {user.roleCode === 'SUPER_ADMIN'
                  ? 'Region VII · Super Admin'
                  : user.areaName ?? user.roleName}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-xs bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="font-display font-bold text-mandiri-navy">CC Control Tower</span>
              <button onClick={() => setMobileOpen(false)} className="p-1 text-slate-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleNav.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium',
                      active ? 'bg-mandiri-tint text-mandiri-navy' : 'text-slate-600'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-md text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-mandiri-navy">
                Region VII / Jawa 2
              </span>
              <span className="text-slate-300">|</span>
              <span className="text-xs text-slate-500">Credit Card Operations</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Reporting Period Selector */}
            <select
              aria-label="Reporting Period"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-mandiri-blue/30"
            >
              {reference.reportingPeriods.map((p) => (
                <option key={p.period_code} value={p.period_code}>
                  {p.label}
                </option>
              ))}
              <option value="ALL">All Periods (Jan–Dec 2026)</option>
            </select>

            {/* Area Selector (Super Admin) or Locked Badge (Area/Branch) */}
            {user.roleCode === 'SUPER_ADMIN' ? (
              <select
                aria-label="Area Filter"
                value={areaId}
                onChange={(e) => setAreaId(e.target.value)}
                className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-mandiri-blue/30"
              >
                <option value="ALL">All 8 Areas (Region VII)</option>
                {reference.areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            ) : (
              <Badge tone="blue" className="hidden md:inline-flex py-1 px-2.5">
                {user.areaName}
                {user.branchName ? ` · ${user.branchName}` : ''}
              </Badge>
            )}

            {/* Notifications Bell */}
            <div className="relative">
              <Button
                variant="outline"
                size="icon"
                aria-label="Notifications"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative"
              >
                <Bell className="h-4 w-4 text-slate-600" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-[16px] rounded-full bg-red-600 px-1 text-[10px] font-bold text-white flex items-center justify-center">
                    {notifications.length}
                  </span>
                )}
              </Button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-panel p-3 z-40">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="text-xs font-semibold text-slate-800">Operational Alerts</span>
                    <button
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-400 hover:text-slate-600"
                    >
                      Close
                    </button>
                  </div>
                  <div className="mt-2 max-h-72 overflow-y-auto space-y-2">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center">No active alerts.</p>
                    ) : (
                      notifications.map((n) => (
                        <Link
                          key={n.id}
                          href={n.action_url ?? '/overview'}
                          onClick={() => setNotifOpen(false)}
                          className="block rounded-lg border border-slate-100 p-2.5 hover:bg-slate-50"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-800">{n.title}</span>
                            <Badge tone={n.severity === 'HIGH' ? 'red' : 'amber'}>{n.severity}</Badge>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-500">{n.message}</p>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Sign out */}
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              className="text-slate-600 hover:text-red-700"
              title="Sign Out"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
