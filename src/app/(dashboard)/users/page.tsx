'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Shield } from 'lucide-react';
import { useControlTower } from '@/components/dashboard/control-tower-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatDateID } from '@/lib/utils';

interface UserItem {
  id: string;
  employee_id: string;
  username: string;
  email: string;
  full_name: string;
  title: string | null;
  role_code: string;
  role_name: string;
  area_name: string | null;
  branch_name: string | null;
  is_active: boolean;
  last_login_at: string | null;
}

export default function UsersPage() {
  const { user, reference } = useControlTower();
  const [users, setUsers] = useState<UserItem[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    employeeId: '',
    username: '',
    email: '',
    fullName: '',
    title: '',
    password: '',
    roleCode: 'AREA_ADMIN',
    areaId: reference.areas[0]?.id ?? '',
    branchId: '',
  });
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    const res = await fetch('/api/users');
    if (res.ok) {
      const json = await res.json();
      setUsers(json.users ?? []);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  if (user.roleCode !== 'SUPER_ADMIN') {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm font-semibold text-red-600">Access Denied (403)</p>
        <p className="text-xs text-slate-500 mt-1">Only Regional Super Admin can manage user accounts.</p>
      </Card>
    );
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        areaId: form.roleCode === 'SUPER_ADMIN' ? null : form.areaId,
        branchId: form.roleCode === 'BRANCH_USER' ? form.branchId : null,
      }),
    });
    if (!res.ok) {
      setError((await res.json()).error ?? 'Failed to create user');
      return;
    }
    setShowCreate(false);
    setForm({ ...form, employeeId: '', username: '', email: '', fullName: '', title: '', password: '' });
    loadUsers();
  }

  async function toggleActive(u: UserItem) {
    await fetch(`/api/users/${u.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !u.is_active }),
    });
    loadUsers();
  }

  const areaBranches = reference.branches.filter((b) => b.area_id === form.areaId);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">User & RBAC Management</h1>
          <p className="text-xs text-slate-500">
            Manage Regional Super Admins, Area Admins, and Branch Users with strict scope enforcement
          </p>
        </div>
        <Button size="sm" onClick={() => setShowCreate(true)}>
          <Plus className="h-4 w-4 mr-1" /> Add User
        </Button>
      </div>

      <Card>
        <CardContent className="pt-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-3">Employee / Name</th>
                <th className="py-2 pr-3">Username</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">Assigned Scope</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Last Login</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-slate-900">{u.full_name}</div>
                    <div className="text-[11px] text-slate-400">{u.employee_id} · {u.title}</div>
                  </td>
                  <td className="py-2.5 pr-3">{u.username}</td>
                  <td className="py-2.5 pr-3">
                    <Badge tone={u.role_code === 'SUPER_ADMIN' ? 'indigo' : u.role_code === 'AREA_ADMIN' ? 'blue' : 'neutral'}>
                      <Shield className="h-3 w-3 mr-1" />
                      {u.role_code}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-3">
                    {u.role_code === 'SUPER_ADMIN'
                      ? 'Region VII (All Areas)'
                      : `${u.area_name ?? '—'}${u.branch_name ? ` · ${u.branch_name}` : ''}`}
                  </td>
                  <td className="py-2.5 pr-3">
                    <Badge tone={u.is_active ? 'emerald' : 'red'}>{u.is_active ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  <td className="py-2.5 pr-3">{formatDateID(u.last_login_at)}</td>
                  <td className="py-2.5 text-right">
                    {u.id !== user.id && (
                      <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => toggleActive(u)}>
                        {u.is_active ? 'Deactivate' : 'Activate'}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <Card className="w-full max-w-md shadow-panel">
            <CardHeader>
              <CardTitle>Create Authorized User</CardTitle>
              <CardDescription>Database trigger enforces Area/Branch scope integrity per role</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreate} className="space-y-3">
                {error && <p className="text-xs text-red-600">{error}</p>}
                <div className="grid grid-cols-2 gap-2.5">
                  <Input
                    placeholder="Employee ID (e.g. EMP-SOL-002)"
                    value={form.employeeId}
                    onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                    required
                  />
                  <Input
                    placeholder="Username"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    required
                  />
                </div>
                <Input
                  placeholder="Full Name"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  required
                />
                <Input
                  type="email"
                  placeholder="Corporate Email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                />
                <Input
                  type="password"
                  placeholder="Initial Password (min 8 chars)"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required
                />
                <select
                  value={form.roleCode}
                  onChange={(e) => setForm({ ...form, roleCode: e.target.value })}
                  className="w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                >
                  <option value="AREA_ADMIN">AREA_ADMIN</option>
                  <option value="BRANCH_USER">BRANCH_USER</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                </select>
                {form.roleCode !== 'SUPER_ADMIN' && (
                  <select
                    value={form.areaId}
                    onChange={(e) => setForm({ ...form, areaId: e.target.value, branchId: '' })}
                    className="w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                  >
                    {reference.areas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                )}
                {form.roleCode === 'BRANCH_USER' && (
                  <select
                    value={form.branchId}
                    onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                    required
                    className="w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                  >
                    <option value="">Select Branch...</option>
                    {areaBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
                    Cancel
                  </Button>
                  <Button type="submit">Create User</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
