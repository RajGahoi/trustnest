import { useEffect, useRef, useState } from 'react';
import { api, type AuthUser } from '../../services/api';

interface Props {
  account: AuthUser | null;
  onSuccess: (user: AuthUser) => void;
}
interface GoogleIdentity {
  initialize(options: {client_id:string; callback:(response:{credential:string}) => void}):void;
  renderButton(element:HTMLElement, options:Record<string,string>):void;
}
declare global { interface Window {
  google?: {accounts:{id:GoogleIdentity}};
} }

// Google initializes once per page. Only a mounted form can handle its response.
let googleClientId = '';
let handleGoogleCredential: ((credential:string)=>void) | undefined;

export function ProviderLogin({account,onSuccess}: Props) {
  const [providers,setProviders] = useState<{googleClientId:string;phoneOtp:boolean}>();
  const [error,setError] = useState('');
  const [challenge,setChallenge] = useState('');
  const [mobile,setMobile] = useState(account?.phone || '');
  const [code,setCode] = useState('');
  const [busy,setBusy] = useState(false);
  const [open,setOpen] = useState(false);
  const [retry,setRetry] = useState(0);
  const target = useRef<HTMLDivElement>(null);
  const onSignedIn = useRef(onSuccess);
  onSignedIn.current = onSuccess;
  const link = Boolean(account);
  const linkMethod = useRef(link);
  linkMethod.current = link;
  useEffect(() => {
    api.providers().then(setProviders).catch(()=>setError('Additional login methods could not load. Reopen to retry.'));
  },[]);
  useEffect(() => {
    const el = target.current;
    if (!providers?.googleClientId || !el) return;
    const receive = async (credential:string) => {
      if (!el.isConnected) return;
      setBusy(true);
      try {
        const result = await api.providerLogin('google',{googleCredential:credential},linkMethod.current);
        onSignedIn.current(result.user);
      } catch(e) { setError(e instanceof Error ? e.message : 'Google sign-in failed.'); }
      finally { setBusy(false); }
    };
    const initialize = () => {
      if (!el.isConnected) return;
      const gis = window.google?.accounts.id;
      if (!gis) return setError('Google sign-in could not load.');
      handleGoogleCredential = receive;
      if (googleClientId !== providers.googleClientId) {
        gis.initialize({
          client_id:providers.googleClientId,
          callback:({credential})=>handleGoogleCredential?.(credential),
        });
        googleClientId = providers.googleClientId;
      }
      gis.renderButton(el,{theme:'outline', size:'large', text:'continue_with'});
    };
    let script: HTMLScriptElement | undefined;
    if (window.google?.accounts?.id) initialize();
    else {
      script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.onload = initialize;
      script.onerror = () => setError('Google sign-in could not load.');
      document.head.append(script);
    }
    return () => {
      if (handleGoogleCredential === receive) handleGoogleCredential = undefined;
      script?.remove();
    };
  },[providers]);
  useEffect(() => {
    if (retry <= 0) return;
    const timer = setTimeout(()=>setRetry(retry-1),1000);
    return () => clearTimeout(timer);
  },[retry]);

  async function submit() {
    setBusy(true);
    setError('');
    try {
      if (challenge) {
        const result = await api.providerLogin('otp/verify',{challengeId:challenge,code},link);
        onSignedIn.current(result.user);
      } else {
        const result = await api.startOtp(mobile,link);
        setChallenge(result.challengeId);
        setRetry(result.retryAfterSeconds);
      }
    } catch(e) { setError(e instanceof Error ? e.message : 'Could not verify phone.'); }
    finally { setBusy(false); }
  }
  const action = 'w-full rounded-xl bg-navy-900 text-white font-bold p-3 disabled:opacity-60 cursor-pointer';
  return <div className="space-y-3 text-sm text-navy-900">
    {link && (providers?.googleClientId || providers?.phoneOtp) && <p>Link another sign-in method to this account</p>}
    {providers?.googleClientId && <div className="flex justify-center" ref={target} />}
    {providers?.phoneOtp && (!open ?
      <button className={action} onClick={()=>setOpen(true)}>{link?'Link phone with OTP':'Continue with phone OTP'}</button> :
      <form className="space-y-2" onSubmit={e=>{e.preventDefault();void submit();}}>
        <label className="block">Indian mobile number
          <input className="block border rounded-xl w-full p-3 mt-1" type="tel" required autoComplete="tel" placeholder="+91 98765 43210" value={mobile} disabled={!!challenge || busy} onChange={e=>setMobile(e.target.value)}/>
        </label>
        {challenge ? <>
          <label className="block">SMS code
            <input className="block border rounded-xl w-full p-3 mt-1" required inputMode="numeric" pattern="[0-9]{4,10}" autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value)}/>
          </label>
          <button type="button" className="underline text-xs" disabled={busy} onClick={()=>{setChallenge('');setError('');setCode('');}}>Change number or resend</button>
        </> : <p className="text-xs">We’ll send one verification SMS. Message rates may apply.</p>}
        <button className={action} disabled={busy || (!challenge && retry>0)}>{busy?'Please wait…':challenge?'Verify OTP':retry?'Resend in '+retry+'s':'Send OTP'}</button>
      </form>)}
    {error && <p role="alert" className="text-red-700 text-xs">{error}</p>}
    {!link && (providers?.googleClientId || providers?.phoneOtp) && <p className="text-center text-xs">Or sign in with your password</p>}
  </div>;
}
