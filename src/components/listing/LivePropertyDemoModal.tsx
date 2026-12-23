import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { Listing } from '../../types';

interface Props {
  listing: Listing | null;
  isOpen: boolean;
  onClose: () => void;
  onOpenSubscriptionModal?: () => void;
}

export function LivePropertyDemoModal({listing, isOpen, onClose}: Props) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(false);
  const start = useRef(0);
  const photos = listing?.images || [];
  const count = photos.length;
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setIndex(i => Math.min(count-1,i+1));
      if (e.key === 'ArrowLeft') setIndex(i => Math.max(0,i-1));
    };
    window.addEventListener('keydown',key);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown',key);
    };
  },[isOpen,count,onClose]);
  if (!listing || !isOpen) return null;
  const active = Math.max(0,Math.min(count-1,index));
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Property gallery" className="fixed inset-0 z-[200] bg-slate-950 text-white flex flex-col justify-center gap-4 p-4 overflow-auto" onClick={e=>e.stopPropagation()}>
      <div className="flex items-center justify-between gap-4 max-w-5xl mx-auto w-full">
        <div><p className="text-xs text-amber-300">3D photo gallery</p><h2 className="font-bold line-clamp-2">{listing.title}</h2></div>
        <button autoFocus className="border rounded-full px-4 py-2" onClick={onClose}>Close</button>
      </div>
      <div className="relative h-[58dvh] shrink-0 overflow-hidden touch-pan-y" style={{perspective:1000}}
        onPointerDown={e=>{start.current=e.clientX;e.currentTarget.setPointerCapture(e.pointerId)}}
        onPointerUp={e=>{const dx=e.clientX-start.current;if(Math.abs(dx)>35)setIndex(Math.max(0,Math.min(count-1,active-Math.sign(dx))))}}>
        {!count && <p>Photos unavailable</p>}
        {photos.map((src,i)=>{
          const d=i-active;
          if(Math.abs(d)>1)return null;
          return <img key={i} draggable={false} src={src} alt={'Property photo '+(i+1)}
            className="absolute inset-0 m-auto w-[78%] h-full object-contain motion-safe:transition-transform duration-300"
            style={{transform:'translateX('+d*85+'%) rotateY('+(-d*47)+'deg) scale('+(d ? .8 : zoom ? 1.5 : 1)+')',opacity:d ? .5 : 1,zIndex:d ? 0 : 1}}/>;
        })}
      </div>
      <div className="flex items-center justify-center gap-4 text-sm">
        <button disabled={!active} className="disabled:opacity-40" onClick={()=>setIndex(active-1)}>Previous</button>
        <span aria-live="polite">{count ? active+1 : 0} / {count}</span>
        <button disabled={active>=count-1} className="disabled:opacity-40" onClick={()=>setIndex(active+1)}>Next</button>
        <button className="rounded-full bg-white text-slate-900 px-4 py-2" onClick={()=>setZoom(!zoom)}>{zoom?'Fit':'Zoom'}</button>
      </div>
    </div>,document.body);
}
