import { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { getMediaUrl } from '../utils/mediaUrl';
import { promoLabel, promoSavings } from '../features/creators/creatorPromo';

const CONFETTI_COLORS = ['#f59e0b', '#111111', '#10b981', '#fb7185', '#ffffff', '#fde68a', '#34d399'];

function buildConfetti(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    left: Math.random() * 100,
    drift: (Math.random() - 0.5) * 180,
    delay: Math.random() * 0.45,
    duration: 2.2 + Math.random() * 1.8,
    size: 6 + Math.random() * 8,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    round: Math.random() > 0.55,
    spin: 360 + Math.random() * 540,
  }));
}

export default function CreatorPromoCelebration({ promo, product, onClose }) {
  const pieces = useMemo(() => buildConfetti(46), []);
  const label = promoLabel(promo);
  const { save, pay, applies, minOrder } = product
    ? promoSavings(product.price, promo)
    : { save: 0, pay: 0, applies: false, minOrder: Number(promo?.minOrderValue) || 0 };
  const creatorName = promo?.creatorName?.trim();

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="creator-promo-title"
    >
      <style>{`
        @keyframes ay-confetti-fall {
          0% { transform: translate3d(0, -18vh, 0) rotate(0deg); opacity: 1; }
          100% { transform: translate3d(var(--drift), 108vh, 0) rotate(var(--spin)); opacity: 0.95; }
        }
        @keyframes ay-promo-pop {
          0% { transform: translateY(28px) scale(0.94); opacity: 0; }
          100% { transform: translateY(0) scale(1); opacity: 1; }
        }
        @keyframes ay-promo-check {
          0% { transform: scale(0.4); opacity: 0; }
          60% { transform: scale(1.08); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
      `}</style>

      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {pieces.map((piece) => (
          <span
            key={piece.id}
            className="absolute top-0 block"
            style={{
              left: `${piece.left}%`,
              width: piece.size,
              height: piece.round ? piece.size : piece.size * 1.7,
              background: piece.color,
              borderRadius: piece.round ? '999px' : '2px',
              ['--drift']: `${piece.drift}px`,
              ['--spin']: `${piece.spin}deg`,
              animation: `ay-confetti-fall ${piece.duration}s ${piece.delay}s linear both`,
            }}
          />
        ))}
      </div>

      <div
        className="relative w-full max-w-md overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white text-neutral-900 shadow-2xl"
        style={{ animation: 'ay-promo-pop 420ms cubic-bezier(0.16, 1, 0.3, 1) both' }}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="bg-black px-6 pb-7 pt-8 text-center text-white">
          <div
            className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-400 text-black"
            style={{ animation: 'ay-promo-check 520ms 80ms cubic-bezier(0.16, 1, 0.3, 1) both' }}
          >
            <Check className="h-8 w-8" strokeWidth={3} />
          </div>
          <p className="text-[11px] font-black uppercase tracking-[0.22em] text-amber-300">
            {creatorName ? `${creatorName} sent you this` : 'Creator drop'}
          </p>
          <h2 id="creator-promo-title" className="mt-2 text-3xl font-black uppercase tracking-tight">
            Promo code applied
          </h2>
          <p className="mt-2 text-sm text-neutral-300">
            {creatorName
              ? `Hey — ${creatorName}'s code is already on this product.`
              : 'Hey — your promo code is already on this product.'}
          </p>
        </div>

        <div className="space-y-4 px-5 py-5">
          {product && (
            <div className="flex items-center gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-3">
              <img
                src={getMediaUrl(product.image, product.name)}
                alt=""
                className="h-16 w-16 rounded-xl object-cover bg-neutral-200"
              />
              <div className="min-w-0 text-left">
                <p className="truncate text-sm font-bold text-neutral-900">{product.name}</p>
                {applies ? (
                  <p className="mt-1 text-sm">
                    <span className="font-black text-neutral-900">₹{pay.toLocaleString('en-IN')}</span>
                    <span className="ml-2 text-neutral-400 line-through">₹{Number(product.price).toLocaleString('en-IN')}</span>
                  </p>
                ) : (
                  <p className="mt-1 text-sm font-black text-neutral-900">
                    ₹{Number(product.price).toLocaleString('en-IN')}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-center">
            <p className="text-[11px] font-black uppercase tracking-[0.18em] text-emerald-700">You got</p>
            <p className="mt-1 text-4xl font-black tracking-tight text-emerald-700">{label}</p>
            {applies && save > 0 && (
              <p className="mt-1 text-sm font-bold text-neutral-800">
                You save ₹{save.toLocaleString('en-IN')} on this drop
              </p>
            )}
            {!applies && minOrder > 0 && (
              <p className="mt-1 text-sm font-medium text-neutral-700">
                Unlocks on orders of ₹{Number(minOrder).toLocaleString('en-IN')} or more
              </p>
            )}
            <div className="mt-3 inline-flex items-center rounded-full bg-black px-4 py-1.5 text-xs font-black tracking-[0.16em] text-amber-300">
              {promo.couponCode}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-2xl bg-black py-3.5 text-xs font-black uppercase tracking-[0.16em] text-white hover:bg-neutral-800"
          >
            {product ? 'Shop this drop' : 'Start shopping'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
