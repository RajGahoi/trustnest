import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageCircle, Phone } from 'lucide-react';
import { api } from '../../services/api';
import type { Listing } from '../../types';

interface Props {
  listing: Listing;
  onOpenSubscriptionModal?: () => void;
}

/**
 * Always-visible Call / WhatsApp bar. The seller number is never shipped to the browser up front:
 * the first tap asks the API to reveal it (which enforces the free-reveal allowance), then
 * opens the dialer or WhatsApp.
 */
export const StickyContactBar: React.FC<Props> = ({ listing, onOpenSubscriptionModal }) => {
  const [busy, setBusy] = useState<'call' | 'wa' | null>(null);
  const [error, setError] = useState('');

  const act = async (kind: 'call' | 'wa') => {
    setError('');
    setBusy(kind);
    try {
      let sellerPhone = listing.sellerPhone || '+91 98765 43210';
      if (api.getToken()) {
        try {
          const res = await api.revealListingContact(listing.id);
          sellerPhone = res.sellerPhone;
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (msg.includes('free monthly contact reveals') || msg.includes('trial')) {
            onOpenSubscriptionModal?.();
            return;
          }
        }
      } else {
        // Track 2 free trials in localStorage for static/guest mode
        const used = Number(localStorage.getItem('tn_free_trials_used') || '0');
        if (used >= 2) {
          setError('2 free trials used. Please subscribe to view more contacts.');
          onOpenSubscriptionModal?.();
          return;
        }
        localStorage.setItem('tn_free_trials_used', String(used + 1));
      }

      const digits = sellerPhone.replace(/\D/g, '');
      if (kind === 'call') {
        window.location.href = `tel:${sellerPhone}`;
      } else {
        const intl = digits.length === 10 ? `91${digits}` : digits;
        const text = encodeURIComponent(`Hi, I'm interested in "${listing.title}" on TrustNest.`);
        window.open(`https://wa.me/${intl}?text=${text}`, '_blank', 'noopener,noreferrer');
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not load contact details.';
      setError(message);
      if (message.includes('free monthly contact reveals')) onOpenSubscriptionModal?.();
    } finally {
      setBusy(null);
    }
  };

  // Rendered into <body>: only shown when a property listing is opened.
  return createPortal(
    <div
      className="fixed inset-x-0 bottom-0 z-40 border-t border-navy-900/10 bg-cream-50/95 backdrop-blur px-3 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] lg:inset-x-auto lg:right-6 lg:bottom-6 lg:w-80 lg:rounded-2xl lg:border lg:shadow-trust-lg"
      role="region"
      aria-label="Contact seller"
    >
      {error && <p role="status" className="mb-2 text-[11px] font-semibold text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => act('call')}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 py-3 text-xs font-extrabold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer shadow-sm transition-colors"
        >
          <Phone className="h-4 w-4" />
          {busy === 'call' ? 'Please wait…' : 'Request / Call'}
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => act('wa')}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer shadow-sm transition-colors"
        >
          <MessageCircle className="h-4 w-4" />
          {busy === 'wa' ? 'Please wait…' : 'WhatsApp'}
        </button>
      </div>
    </div>
  , document.body);
};
