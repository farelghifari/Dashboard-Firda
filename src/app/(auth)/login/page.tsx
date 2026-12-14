'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Shield, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Authentication failed.');
      } else {
        router.push('/overview');
        router.refresh();
      }
    } catch {
      setError('Unable to reach authentication service.');
    } finally {
      setLoading(false);
    }
  }

  function fillDevAccount(u: string, pw = 'MandiriCC#2026!') {
    setUsername(u);
    setPassword(pw);
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-mandiri-navy text-white font-display font-bold text-lg shadow-sm">
            BM
          </div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Credit Card Business Control Tower
          </h1>
          <p className="text-xs text-slate-500">
            PT Bank Mandiri (Persero) Tbk · Region VII / Jawa 2
          </p>
        </div>

        <Card className="shadow-panel">
          <CardHeader>
            <CardTitle className="text-base">Authorized Sign In</CardTitle>
            <CardDescription>
              Server-enforced Role-Based Access Control (Region / Area / Branch)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700" htmlFor="username">
                  Username
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. rbm.region7 or admin.yog"
                    className="pl-9"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700" htmlFor="password">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="pl-9"
                    required
                  />
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Signing in...' : 'Sign In to Control Tower'}
              </Button>
            </form>

            {process.env.NODE_ENV !== 'production' && (
              <div className="mt-5 pt-4 border-t border-slate-100">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 mb-2">
                  <Shield className="h-3.5 w-3.5 text-mandiri-blue" />
                  Development Quick-Fill Accounts
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { u: 'admin', p: 'admin', label: 'Dev Admin (admin/admin)' },
                    { u: 'rbm.region7', p: 'MandiriCC#2026!', label: 'Super Admin (Reg VII)' },
                    { u: 'admin.smp', p: 'MandiriCC#2026!', label: '135 - Smg Pemuda' },
                    { u: 'admin.yog', p: 'MandiriCC#2026!', label: '137 - Yogyakarta' },
                    { u: 'admin.pwt', p: 'MandiriCC#2026!', label: '180 - Purwokerto' },
                    { u: 'admin.teg', p: 'MandiriCC#2026!', label: '139 - Tegal' },
                  ].map((acc) => (
                    <button
                      key={acc.u}
                      type="button"
                      onClick={() => fillDevAccount(acc.u, acc.p)}
                      className="text-left rounded border border-slate-200 px-2 py-1.5 text-[11px] text-slate-600 hover:bg-slate-50 hover:border-mandiri-blue/40 transition-colors"
                    >
                      <div className="font-medium text-slate-800 truncate">{acc.label}</div>
                      <div className="text-[10px] text-slate-400 truncate">{acc.u}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
