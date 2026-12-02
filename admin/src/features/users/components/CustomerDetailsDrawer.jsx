import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Ban, CheckCircle2, Mail, MapPin, Phone, ShoppingBag, X } from 'lucide-react';
import { fetchUserById } from '../usersSlice';
import StatusBadge from '../../../components/StatusBadge';

function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatMoney(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}

export default function CustomerDetailsDrawer({ customer, onClose, onToggleStatus }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const current = useSelector((state) => state.users.current);
  const [shown, setShown] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    dispatch(fetchUserById(customer._id)).then((action) => {
      if (!active) return;
      if (fetchUserById.rejected.match(action)) {
        setError(action.payload || 'Could not load customer details');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [customer._id, dispatch]);

  const detail = current?._id === customer._id ? current : null;
  const user = {
    ...(detail || {}),
    ...customer,
    orders: detail?.orders,
    addresses: detail?.addresses?.length ? detail.addresses : customer.addresses,
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close customer details"
        className={`absolute inset-0 bg-slate-900/30 transition-opacity duration-200 ${shown ? 'opacity-100' : 'opacity-0'}`}
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${user.name || 'Customer'} details`}
        className={`relative flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl transition-transform duration-200 ease-out ${
          shown ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <p className="text-sm font-bold text-slate-900">Customer details</p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="border-b border-slate-100 px-5 py-5">
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-indigo-200/60 bg-indigo-100 text-base font-bold text-indigo-700">
                {user.name?.charAt(0).toUpperCase() || '?'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="truncate text-base font-bold text-slate-900">{user.name}</h2>
                  <StatusBadge status={user.status} />
                </div>
                <p className="mt-0.5 truncate text-xs font-medium text-slate-400">{user.email}</p>
                <p className="mt-1 text-xs font-medium text-slate-400">Customer since {formatDate(user.createdAt)}</p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Orders</p>
                <p className="mt-0.5 text-lg font-extrabold text-slate-900">{user.totalOrders ?? 0}</p>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Total spent</p>
                <p className="mt-0.5 text-lg font-extrabold text-slate-900">{formatMoney(user.totalSpent)}</p>
              </div>
            </div>
          </div>

          <div className="space-y-5 px-5 py-5">
            <section>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Contact</h3>
              <div className="space-y-2">
                <p className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="truncate">{user.email || '—'}</span>
                </p>
                <p className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                  {user.phone || '—'}
                </p>
              </div>
            </section>

            {error && (
              <p className="rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">{error}</p>
            )}

            <section>
              <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                <MapPin className="h-3.5 w-3.5" /> Saved addresses
              </h3>
              {loading ? (
                <div className="space-y-2">
                  <div className="h-16 animate-pulse rounded-lg bg-slate-100" />
                  <div className="h-16 animate-pulse rounded-lg bg-slate-100" />
                </div>
              ) : error ? null : !user.addresses?.length ? (
                <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-xs font-medium text-slate-400">
                  No saved addresses
                </p>
              ) : (
                <div className="space-y-2">
                  {user.addresses.map((address) => (
                    <div key={address._id} className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5 text-xs text-slate-600">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-slate-800">{address.fullName}</p>
                        {address.isDefault && (
                          <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">Default</span>
                        )}
                      </div>
                      <p className="mt-1">
                        {address.line1}
                        {address.line2 ? `, ${address.line2}` : ''}, {address.city}, {address.state} - {address.pincode}
                      </p>
                      <p className="mt-0.5 text-slate-400">{address.phone}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                <ShoppingBag className="h-3.5 w-3.5" /> Recent orders
              </h3>
              {loading ? (
                <div className="space-y-2">
                  <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
                  <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
                </div>
              ) : error ? null : !user.orders?.length ? (
                <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-xs font-medium text-slate-400">
                  No orders placed yet
                </p>
              ) : (
                <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-100">
                  {user.orders.map((order) => (
                    <button
                      key={order._id}
                      type="button"
                      onClick={() => navigate(`/orders/${order._id}`)}
                      className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left transition hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800">
                          {order.orderNumber || `#${String(order._id).slice(-6)}`}
                        </p>
                        <p className="text-xs font-medium text-slate-400">{formatDate(order.createdAt)}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{formatMoney(order.total)}</span>
                        <StatusBadge status={order.status} />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>

        <div className="border-t border-slate-100 px-5 py-4">
          <button
            type="button"
            onClick={() => onToggleStatus(user)}
            className={`inline-flex w-full items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-sm font-bold transition hover:scale-[1.01] active:scale-[0.99] ${
              user.status === 'blocked'
                ? 'border-emerald-200/70 bg-emerald-50/80 text-emerald-700 hover:bg-emerald-100'
                : 'border-rose-200/70 bg-rose-50/80 text-rose-700 hover:bg-rose-100'
            }`}
          >
            {user.status === 'blocked' ? <CheckCircle2 className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
            {user.status === 'blocked' ? 'Unblock customer' : 'Block customer'}
          </button>
        </div>
      </aside>
    </div>
  );
}
