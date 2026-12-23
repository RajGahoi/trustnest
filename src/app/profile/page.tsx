import React, { useEffect, useState } from 'react';
import { ShieldCheck, Lock, Smartphone, Laptop, UserCircle2 } from 'lucide-react';
import { api } from '../../services/api';
import type { AuthUser } from '../../services/api';

interface SessionRow {
  id: string;
  user_agent?: string | null;
  ip_address?: string | null;
  created_at: string;
  current?: boolean;
}

const deviceLabel = (ua?: string | null) => {
  if (!ua) return 'Unknown device';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
};

export const ProfilePage: React.FC<{ onSignIn?: () => void }> = () => {
  const [user, setUser] = useState<AuthUser | null>(api.getCurrentUser());
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [error, setError] = useState('');
  const loggedIn = Boolean(api.getToken());
  useEffect(()=>{
    const refresh = () => {setUser(api.getCurrentUser());setSessions([]);setError('');};
    window.addEventListener('tn-session',refresh);
    return ()=>window.removeEventListener('tn-session',refresh);
  },[]);

  useEffect(() => {
    if (!loggedIn) return;
    api.getMe().then(setUser).catch(e => setError(e instanceof Error ? e.message : 'Could not load your profile.'));
    api.getSessions().then(rows => setSessions(rows as SessionRow[])).catch(() => {});
  }, [loggedIn, user?.id]);

  const revoke = async (id: string) => {
    try {
      await api.revokeSession(id);
      setSessions(prev => prev.filter(s => s.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not end that session.');
    }
  };

  if (!loggedIn || !user) {
    return (
      <div className="pt-24 pb-24 max-w-xl mx-auto px-4 text-center space-y-3">
        <UserCircle2 className="w-14 h-14 mx-auto text-navy-600" />
        <h1 className="text-2xl font-extrabold text-navy-900">You&apos;re not signed in</h1>
        <button className="bg-navy-900 text-white text-sm rounded-xl px-5 py-3 font-bold" onClick={()=>window.dispatchEvent(new Event('tn-login'))}>Sign in or create an account</button>
      </div>
    );
  }

  const verified = user.verified_status === 'VERIFIED';

  return (
    <div className="pt-24 pb-24 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
      <div className="bg-cream-50 rounded-3xl p-6 sm:p-8 border border-navy-900/10 shadow-trust flex flex-col sm:flex-row items-center gap-6">
        <div aria-hidden className="w-20 h-20 rounded-2xl bg-navy-900 text-amber-soft flex items-center justify-center text-3xl font-extrabold border-2 border-orange-500 shadow-md">
          {(user.name || user.email).trim().charAt(0).toUpperCase()}
        </div>
        <div className="space-y-1 text-center sm:text-left flex-1">
          <h1 className="text-2xl font-extrabold text-navy-900">{user.name}</h1>
          <p className="text-xs text-navy-700">{user.email}{user.phone ? ` · ${user.phone}` : ''}</p>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-navy-900 text-amber-soft text-[10px] font-extrabold uppercase rounded-full tracking-wider mt-2">
            <ShieldCheck className="w-3.5 h-3.5 text-orange-500" />
            {user.role} account
          </div>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-6 border border-navy-900/10 flex items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold text-navy-600 uppercase tracking-wider">Identity verification</div>
          <div className="text-lg font-extrabold text-navy-900 mt-0.5">{verified ? 'Verified by TrustNest' : 'Not verified yet'}</div>
          <p className="text-xs text-navy-700">{verified ? 'Our team has reviewed your identity documents.' : 'Upload your documents when posting a listing to start verification.'}</p>
        </div>
        <span className={`px-3 py-1.5 font-extrabold text-xs rounded-full uppercase ${verified ? 'bg-navy-900 text-white' : 'bg-cream-200 text-navy-900'}`}>
          {verified ? 'Verified' : user.verified_status.toLowerCase()}
        </span>
      </div>

      {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}

      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-navy-900/10 shadow-trust space-y-4">
        <h2 className="text-lg font-extrabold text-navy-900 flex items-center gap-2">
          <Lock className="w-5 h-5 text-orange-500" />
          Where you&apos;re signed in
        </h2>
        {sessions.length === 0 && <p className="text-xs text-navy-700">No active sessions found.</p>}
        <div className="space-y-3">
          {sessions.map(sess => (
            <div key={sess.id} className="p-4 bg-cream-50 rounded-2xl border border-navy-900/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {/Android|iPhone|iPad/.test(sess.user_agent || '') ? <Smartphone className="w-5 h-5 text-orange-500" /> : <Laptop className="w-5 h-5 text-navy-900" />}
                <div>
                  <div className="text-xs font-bold text-navy-900">
                    {deviceLabel(sess.user_agent)} {sess.current && <span className="text-navy-600 ml-1">(this device)</span>}
                  </div>
                  <div className="text-[11px] text-navy-700">
                    {sess.ip_address ? `IP ${sess.ip_address} · ` : ''}signed in {new Date(sess.created_at).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
              {!sess.current && (
                <button type="button" onClick={() => revoke(sess.id)} className="px-3 py-1 bg-cream-200 hover:bg-navy-900 hover:text-white text-navy-900 text-xs font-bold rounded-xl transition-colors cursor-pointer">
                  Sign out
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
