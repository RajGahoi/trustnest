import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';

interface QueueRow {
  id: string;
  title: string;
  city: string;
  sellerName: string;
  sellerType: string;
  status: string;
  claims: { reraId: string | null; zeroBrokerage: boolean };
  badges: { badge: string; status: string; evidenceNote: string; reviewer: string; reviewedAt: string }[];
}

const BADGE_LABEL: Record<string, string> = { RERA: 'RERA Verified', OWNER: 'Owner Verified', ZERO_BROKERAGE: 'Zero Brokerage' };
const HELP: Record<string, string> = {
  RERA: 'Check the number on the state RERA website and confirm it matches this project/promoter.',
  OWNER: 'Check ID and proof of ownership documents and confirm the seller by phone.',
  ZERO_BROKERAGE: 'Confirm with the seller that no brokerage is charged to the buyer.',
};

export const BadgeReviewPanel: React.FC = () => {
  const [rows, setRows] = useState<QueueRow[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await api.getBadgeQueue());
      setMessage('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not load the queue. Sign in as an admin or moderator.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const decide = async (row: QueueRow, badge: string, status: 'APPROVED' | 'REJECTED' | 'REVOKED') => {
    const key = `${row.id}:${badge}`;
    try {
      await api.decideBadge(row.id, badge, status, notes[key] || '');
      setNotes(n => ({ ...n, [key]: '' }));
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save the decision.');
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-navy-700">Badges appear on listings only after you approve them here. Every decision needs a note of what you checked and is written to the audit log.</p>
      {message && <p role="alert" className="text-sm font-semibold text-amber-900 bg-amber-50 border border-amber-300 rounded-xl p-3">{message}</p>}
      {loading && <p className="text-xs text-navy-600">Loading…</p>}
      {!loading && rows.length === 0 && !message && <p className="text-sm text-navy-700">No listings to review.</p>}
      {rows.map(row => (
        <div key={row.id} className="bg-white border border-navy-900/10 rounded-2xl p-4 space-y-3">
          <div>
            <div className="text-sm font-extrabold text-navy-900">{row.title}</div>
            <div className="text-[11px] text-navy-600">{row.city} · {row.sellerName} ({row.sellerType}) · {row.status}</div>
            <div className="text-[11px] text-navy-700 mt-1">
              Seller claims: RERA number {row.claims.reraId || 'none given'} · {row.claims.zeroBrokerage ? 'says no brokerage' : 'no zero-brokerage claim'}
            </div>
          </div>
          {Object.keys(BADGE_LABEL).map(badge => {
            const current = row.badges.find(b => b.badge === badge);
            const key = `${row.id}:${badge}`;
            return (
              <div key={badge} className="border-t border-navy-900/10 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-navy-900">{BADGE_LABEL[badge]}</span>
                  <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${current?.status === 'APPROVED' ? 'bg-navy-900 text-white' : 'bg-cream-200 text-navy-900'}`}>
                    {current ? current.status : 'Not reviewed'}
                  </span>
                </div>
                <p className="text-[11px] text-navy-600 mt-0.5">{HELP[badge]}</p>
                {current && <p className="text-[11px] text-navy-700 mt-1">Last note by {current.reviewer}: {current.evidenceNote}</p>}
                <div className="mt-2 flex flex-col sm:flex-row gap-2">
                  <input
                    aria-label={`Evidence note for ${BADGE_LABEL[badge]}`}
                    value={notes[key] || ''}
                    onChange={e => setNotes(n => ({ ...n, [key]: e.target.value }))}
                    placeholder="What did you check? (required)"
                    className="flex-1 px-3 py-2 bg-cream-50 border border-navy-900/15 rounded-xl text-xs text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <button type="button" onClick={() => decide(row, badge, 'APPROVED')} className="px-3 py-2 rounded-xl bg-navy-900 text-white text-xs font-bold cursor-pointer">Approve</button>
                  <button type="button" onClick={() => decide(row, badge, current?.status === 'APPROVED' ? 'REVOKED' : 'REJECTED')} className="px-3 py-2 rounded-xl bg-cream-200 text-navy-900 text-xs font-bold cursor-pointer">
                    {current?.status === 'APPROVED' ? 'Revoke' : 'Reject'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
};
