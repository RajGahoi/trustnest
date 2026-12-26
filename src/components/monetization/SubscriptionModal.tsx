import { createPortal } from 'react-dom';
import React, { useState } from 'react';
import { X, Check, Sparkles } from 'lucide-react';
import { BUYER_SUBSCRIPTION_PLANS, SELLER_SUBSCRIPTION_PLANS } from '../../domain/monetization/plans';
import type { SubscriptionPlan } from '../../types';
import { api } from '../../services/api';
import { formatINR } from '../../domain/india/currency';

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultAudience?: 'BUYER' | 'SELLER';
}

declare global { interface Window { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void; on: (ev: string, cb: () => void) => void } } }

const expiryDate = (timestamp:string) => new Date(timestamp).toLocaleDateString('en-IN', {
  day:'numeric', month:'short', year:'numeric', timeZone:'Asia/Kolkata',
});

function loadRazorpayScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = 'https://checkout.razorpay.com/v1/checkout.js';
    el.onload = () => resolve();
    el.onerror = () => reject(new Error('Could not load the payment window. Check your connection and try again.'));
    document.body.appendChild(el);
  });
}

async function openRazorpay(
  checkout: { providerRef?: string; razorpayKeyId?: string; amountINR?: number; planName?: string },
  user: { name?: string; email?: string; phone?: string } | null
): Promise<{ razorpay_payment_id: string; razorpay_signature: string }> {
  await loadRazorpayScript();
  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: checkout.razorpayKeyId,
      order_id: checkout.providerRef,
      amount: (checkout.amountINR || 0) * 100,
      currency: 'INR',
      name: 'TrustNest',
      description: checkout.planName,
      prefill: { name: user?.name, email: user?.email, contact: user?.phone },
      retry: { enabled: false },
      theme: { color: '#073F59' },
      handler: (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
        resolve({ razorpay_payment_id: r.razorpay_payment_id, razorpay_signature: r.razorpay_signature }),
      modal: { ondismiss: () => reject(new Error('Checkout closed. Check your active plans before trying again.')) },
    });
    rzp.on('payment.failed', () => reject(new Error('Payment failed. No plan was activated.')));
    rzp.open();
  });
}

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  isOpen,
  onClose,
  defaultAudience = 'BUYER'
}) => {
  const [audience, setAudience] = useState<'BUYER' | 'SELLER'>(defaultAudience);
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan>(
    defaultAudience === 'BUYER' ? BUYER_SUBSCRIPTION_PLANS[1] : SELLER_SUBSCRIPTION_PLANS[1]
  );
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const [membership,setMembership] = useState<Awaited<ReturnType<typeof api.getMySubscriptions>> | null>(null);
  const [statusError,setStatusError] = useState(false);
  const [checking,setChecking] = useState(false);
  const requestId = React.useRef(0);
  const refresh = React.useCallback(async () => {
    const id = ++requestId.current;
    setChecking(true);
    setStatusError(false);
    try {
      const data = await api.getMySubscriptions();
      if (id === requestId.current) setMembership(data);
    } catch {
      if (id === requestId.current) setStatusError(true);
    } finally {
      if (id === requestId.current) setChecking(false);
    }
  },[]);
  React.useEffect(()=>{
    setResult(null);
    setMembership(null);
    setStatusError(false);
    setChecking(false);
    if (isOpen && api.getToken()) void refresh();
    return () => { requestId.current++; };
  },[isOpen,refresh]);
  const active = membership?.active ?? [];
  const alreadyActive = active.some(a => a.planId === selectedPlan.id);
  const unavailable = selectedPlan.priceINR > 0 && membership?.paymentsEnabled === false;
  const blocked = busy || Boolean(api.getToken() && (checking || !membership || statusError || alreadyActive || unavailable));
  const subscribe = async () => {
    if (blocked) return;
    setResult(null);
    if (!api.getToken()) {
      onClose();
      window.dispatchEvent(new Event('tn-login'));
      return;
    }
    setBusy(true);
    try {
      const checkout = await api.checkoutPlan(selectedPlan.id);
      if (checkout.requiresPayment) {
        let payment: { razorpay_payment_id: string; razorpay_signature: string } | undefined;
        if (checkout.provider === 'razorpay') {
          payment = await openRazorpay(checkout, api.getCurrentUser());
        }
        const done = await api.confirmPlan(checkout.subscriptionId, payment);
        if(done.status!=='ACTIVE') throw new Error('This payment was refunded or is inactive.');
        setResult({ ok: true, text: `${selectedPlan.name} is active until ${expiryDate(done.expiresAt)}.` });
      } else {
        setResult({ ok: true, text: `${selectedPlan.name} is active on your account.` });
      }
    } catch (e) {
      setResult({ ok: false, text: e instanceof Error ? e.message : 'Could not complete the subscription.' });
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  if (!isOpen) return null;
  const currentPlans = audience === 'BUYER' ? BUYER_SUBSCRIPTION_PLANS : SELLER_SUBSCRIPTION_PLANS;

  return createPortal(
    <div role="dialog" aria-label="Subscription plans" className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4 bg-navy-950/80 backdrop-blur-md overflow-y-auto">
      <div className="bg-cream-50 w-full max-w-4xl rounded-3xl p-5 sm:p-8 border border-navy-900/15 shadow-2xl relative max-h-[94vh] overflow-y-auto text-navy-900 my-auto">
        <button type="button" onClick={onClose} disabled={busy} className="absolute top-4 right-4 p-2 rounded-full hover:bg-cream-200 text-navy-900 cursor-pointer" aria-label="Close modal">
          <X className="w-5 h-5" />
        </button>

        <div className="text-center max-w-xl mx-auto mb-6">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-orange-500/10 text-orange-500 rounded-full text-xs font-extrabold uppercase tracking-wider mb-2">
            <Sparkles className="w-3.5 h-3.5" /> Clear subscription pricing
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-navy-900">Plans for buyers and property owners</h2>
          <p className="text-xs text-navy-700 mt-1">{audience==='SELLER' ? 'Featured slots apply to your most recently published properties. Plans do not renew automatically.' : 'One-time payments. The highest active monthly contact allowance applies. Plans do not stack.'}</p>
          <div className="inline-flex p-1 bg-cream-200 rounded-2xl mt-4">
            {(['BUYER', 'SELLER'] as const).map(option => (
              <button key={option} disabled={busy} type="button" onClick={() => {
                setAudience(option);
                setSelectedPlan((option === 'BUYER' ? BUYER_SUBSCRIPTION_PLANS : SELLER_SUBSCRIPTION_PLANS)[1]);
                setResult(null);
              }} className={`px-5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${audience === option ? 'bg-navy-900 text-white shadow' : 'text-navy-700 hover:text-navy-900'}`}>
                {option === 'BUYER' ? 'Buyer plans' : 'Owner & builder plans'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {currentPlans.map(plan => {
            const isSelected = selectedPlan.id === plan.id;
            return (
              <button disabled={busy} key={plan.id} type="button" onClick={() => { setSelectedPlan(plan); setResult(null); }}
                className={`text-left rounded-2xl p-5 border transition-all flex flex-col justify-between relative ${isSelected ? 'bg-navy-900 text-white border-orange-500 ring-2 ring-orange-500/40 shadow-xl' : 'bg-white border-navy-900/10 hover:border-navy-900/30 text-navy-900'}`}>
                {plan.popular && <span className="absolute -top-2.5 right-4 bg-orange-500 text-white text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full shadow">Popular</span>}
                <span>
                  <span className="block font-extrabold text-sm mb-1">{plan.name}</span>
                  <span className="flex items-baseline gap-1 my-3">
                    <span className="text-2xl font-extrabold">{plan.priceINR === 0 ? 'FREE' : formatINR(plan.priceINR)}</span>
                    {plan.priceINR > 0 && <span className={`text-[10px] font-semibold ${isSelected ? 'text-gray-300' : 'text-gray-500'}`}>/{plan.durationDays} days</span>}
                  </span>
                  <ul className="space-y-2 text-xs mb-4">{plan.features.map((feature, index) => (
                    <li key={index} className="flex items-start gap-1.5"><Check className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${isSelected ? 'text-orange-400' : 'text-emerald-600'}`} /><span className={isSelected ? 'text-gray-200' : 'text-navy-700'}>{feature}</span></li>
                  ))}</ul>
                </span>
                <span className={`block text-center w-full py-2 rounded-xl text-xs font-extrabold ${isSelected ? 'bg-orange-500 text-white' : 'bg-cream-200 text-navy-900'}`}>{isSelected ? 'Selected' : 'Choose plan'}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 bg-white rounded-2xl border border-navy-900/10">
          <div><span className="text-xs text-navy-700">Selected: </span><span className="font-extrabold text-navy-900">{selectedPlan.name}</span><span className="text-xs text-orange-600 font-bold ml-2">{selectedPlan.priceINR === 0 ? '(Free)' : `${formatINR(selectedPlan.priceINR)}`}</span></div>
          <button type="button" onClick={subscribe} disabled={blocked} className="disabled:opacity-60 px-6 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-extrabold rounded-xl text-xs cursor-pointer transition-colors">
            {busy ? 'Please wait…' : !api.getToken() ? 'Login to subscribe' : checking ? 'Checking plan…' : statusError ? 'Status unavailable' : alreadyActive ? 'Active plan' : unavailable ? 'Payments unavailable' : selectedPlan.priceINR === 0 ? 'Select free plan' : 'Subscribe'}
          </button>
        </div>
        {api.getToken() && <div className="mt-3 text-xs">
          {active.map(a=><p key={a.id}>Active · {[...BUYER_SUBSCRIPTION_PLANS,...SELLER_SUBSCRIPTION_PLANS].find(p=>p.id===a.planId)?.name} until {expiryDate(a.expiresAt)}</p>)}
          {statusError && <p role="alert">We could not check your plan. Refresh your payment status before trying again.</p>}
          {!statusError && unavailable && !alreadyActive && <p role="status">Online payments are currently unavailable. You can still use your free allowance.</p>}
          <button type="button" disabled={busy || checking} onClick={refresh} className="underline mt-2">Refresh payment status</button>
        </div>}
        {result && (
          <p role="status" className={`mt-4 p-3 border text-sm rounded-xl ${result.ok ? 'bg-navy-50 border-navy-200 text-navy-900' : 'bg-amber-50 border-amber-300 text-amber-950'}`}>
            {result.text}
          </p>
        )}
      </div>
    </div>
, document.body);
};
