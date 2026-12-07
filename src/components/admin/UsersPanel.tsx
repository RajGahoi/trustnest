import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';

type Row = { id: string; email: string; name: string; role: string; verifiedStatus: string };

export const UsersPanel: React.FC = () => {
  const [rows, setRows] = useState<Row[]>([]);
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    try { setRows(await api.listUsers()); setMessage(''); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Could not load users. Only admins can manage users.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const change = async (row: Row, role: 'ADMIN' | 'MODERATOR' | 'USER') => {
    if (!window.confirm(`Change ${row.email} to ${role}? They will be signed out and must log in again.`)) return;
    try { await api.setUserRole(row.id, role); await load(); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Could not change the role.'); }
  };

  const shown = rows.filter(r => `${r.email} ${r.name}`.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="space-y-4">
      <p className="text-xs text-navy-700">Moderators can review verification badges. Admins can also manage users. Changes are audit-logged and sign the person out.</p>
      <input aria-label="Search users" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by name or email"
        className="w-full sm:w-80 px-3 py-2 bg-cream-50 border border-navy-900/15 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-orange-500" />
      {message && <p role="alert" className="text-sm font-semibold text-amber-900 bg-amber-50 border border-amber-300 rounded-xl p-3">{message}</p>}
      <div className="overflow-x-auto bg-white border border-navy-900/10 rounded-2xl">
        <table className="min-w-full text-xs">
          <thead className="text-left text-navy-600"><tr><th className="p-3">Name</th><th className="p-3">Email</th><th className="p-3">Role</th><th className="p-3">Change role</th></tr></thead>
          <tbody>
            {shown.map(r => (
              <tr key={r.id} className="border-t border-navy-900/10">
                <td className="p-3 font-semibold text-navy-900">{r.name}</td>
                <td className="p-3 text-navy-700">{r.email}</td>
                <td className="p-3"><span className="px-2 py-0.5 rounded-full bg-cream-200 text-navy-900 font-bold">{r.role}</span></td>
                <td className="p-3">
                  {r.role === 'SUPER_ADMIN' ? <span className="text-navy-600">Protected</span> : (
                    <select aria-label={`Role for ${r.email}`} value={r.role} onChange={e => change(r, e.target.value as 'ADMIN' | 'MODERATOR' | 'USER')}
                      className="px-2 py-1 bg-white border border-navy-900/15 rounded-lg text-xs">
                      <option value="USER">USER</option><option value="MODERATOR">MODERATOR</option><option value="ADMIN">ADMIN</option>
                      {!['USER', 'MODERATOR', 'ADMIN'].includes(r.role) && <option value={r.role} disabled>{r.role}</option>}
                    </select>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
