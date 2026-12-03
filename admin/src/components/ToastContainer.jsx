import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { subscribeToToasts } from '../utils/toast';

const STYLE_MAP = {
  error: {
    container: 'bg-neutral-950 text-white border-rose-500/40 shadow-2xl',
    icon: <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />,
    badge: 'bg-rose-500/20 text-rose-300',
  },
  success: {
    container: 'bg-neutral-950 text-white border-emerald-500/40 shadow-2xl',
    icon: <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />,
    badge: 'bg-emerald-500/20 text-emerald-300',
  },
  warning: {
    container: 'bg-neutral-950 text-white border-amber-500/40 shadow-2xl',
    icon: <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />,
    badge: 'bg-amber-500/20 text-amber-300',
  },
  info: {
    container: 'bg-neutral-950 text-white border-sky-500/40 shadow-2xl',
    icon: <Info className="h-4 w-4 text-sky-400 shrink-0" />,
    badge: 'bg-sky-500/20 text-sky-300',
  },
};

export default function ToastContainer() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    const timers = new Map();

    const unsubscribe = subscribeToToasts((event) => {
      if (event.action === 'remove') {
        setToasts((prev) => prev.filter((t) => t.id !== event.id));
        const timer = timers.get(event.id);
        if (timer) {
          clearTimeout(timer);
          timers.delete(event.id);
        }
        return;
      }

      if (event.action === 'add' && event.toast) {
        const item = event.toast;
        setToasts((prev) => [...prev.slice(-3), item]);
        const timer = setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== item.id));
          timers.delete(item.id);
        }, item.duration);
        timers.set(item.id, timer);
      }
    });

    return () => {
      unsubscribe();
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-[9999] flex justify-center px-4"
    >
      <style>{`@keyframes ay-popup-in { 0% { opacity: 0; transform: translateY(16px) scale(0.98); } 100% { opacity: 1; transform: translateY(0) scale(1); } }`}</style>
      <div className="flex w-full max-w-md flex-col-reverse items-center gap-2">
      {toasts.map((item) => {
        const style = STYLE_MAP[item.type] || STYLE_MAP.info;
        return (
          <div
            key={item.id}
            role="status"
            style={{ animation: 'ay-popup-in 280ms cubic-bezier(0.16, 1, 0.3, 1) both' }}
            className={`pointer-events-auto w-full flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold backdrop-blur-md ${style.container}`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {style.icon}
              <span className="leading-snug break-words">{item.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== item.id))}
              className="rounded-md p-1 text-neutral-400 hover:bg-white/10 hover:text-white transition shrink-0 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
      </div>
    </div>
  );
}
