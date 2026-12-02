import { createPortal } from 'react-dom';
import { Download, X } from 'lucide-react';
import { downloadOrderReceipt, isCustomerEmail } from '../downloadReceipt';
import toast from '../../../utils/toast';

export default function ReceiptReadyPopup({ open, order, email, onClose }) {
  if (!open || !order) return null;
  const number = order.orderNumber || String(order._id || '').slice(-6).toUpperCase();
  const sent = isCustomerEmail(email);

  const download = () => {
    downloadOrderReceipt(order);
    toast.success('Receipt downloaded');
  };

  return createPortal(
    <div className="fixed inset-0 z-[220] flex items-center justify-center bg-black/55 p-4">
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 text-neutral-900 shadow-2xl"
        style={{ animation: 'ay-popup-in 280ms cubic-bezier(0.16, 1, 0.3, 1) both' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-ready-title"
      >
        <style>{`@keyframes ay-popup-in { 0% { opacity: 0; transform: translateY(10px) scale(0.94); } 100% { opacity: 1; transform: translateY(0) scale(1); } }`}</style>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-black uppercase tracking-[0.16em] text-emerald-700">Receipt ready</p>
            <h2 id="receipt-ready-title" className="mt-1 text-xl font-black">Order #{number}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1 text-neutral-400 hover:bg-neutral-100" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-3 text-sm text-neutral-600">
          {sent
            ? `Your receipt is ready to download. A copy was also sent to ${email}.`
            : 'Your receipt is ready to download. Add an email on your profile if you want it sent as a message.'}
        </p>
        <p className="mt-2 text-sm font-black">₹{Number(order.total || 0).toLocaleString('en-IN')}</p>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={download}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-black py-3 text-xs font-black uppercase tracking-wider text-white"
          >
            <Download className="h-4 w-4" /> Download receipt
          </button>
          <button type="button" onClick={onClose} className="rounded-xl border border-neutral-200 px-4 text-xs font-bold">
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
