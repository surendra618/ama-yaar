import { useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Search, Eye, Box, ShoppingBag, IndianRupee, CreditCard, Receipt, Truck } from 'lucide-react';
import { fetchOrders } from '../ordersSlice';
import DataTable from '../../../components/DataTable';
import Pagination from '../../../components/Pagination';
import StatusBadge from '../../../components/StatusBadge';
import StatCard from '../../dashboard/components/StatCard';
import useSessionState from '../../../hooks/useSessionState';

const PERIODS = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last7', label: 'Last 7 days' },
  { value: 'last30', label: 'Last 30 days' },
  { value: 'thisMonth', label: 'This month' },
  { value: 'all', label: 'All time' },
];

const PAYMENTS = [
  { value: 'all', label: 'All payments' },
  { value: 'paid', label: 'Paid' },
  { value: 'pending', label: 'Payment pending' },
  { value: 'cod', label: 'COD' },
  { value: 'online', label: 'Online' },
];

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'placed', label: 'Placed' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'returned', label: 'Returned' },
  { value: 'overdue', label: 'Overdue' },
];

export default function OrdersListPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { items, pagination, status, kpis, overdueCount } = useSelector((state) => state.orders);
  const [search, setSearch] = useSessionState('orders.search', '');
  const [tab, setTab] = useSessionState('orders.tab', 'all');
  const [period, setPeriod] = useSessionState('orders.period', 'today');
  const [payment, setPayment] = useSessionState('orders.payment', 'all');
  const [page, setPage] = useSessionState('orders.page', 1);
  const periodLabel = PERIODS.find((item) => item.value === period)?.label || 'Today';

  useEffect(() => {
    dispatch(fetchOrders({ search, status: tab, period, payment, page, limit: 10 }));
  }, [dispatch, search, tab, period, payment, page]);

  const columns = [
    {
      key: 'order',
      header: 'Order',
      render: (o) => (
        <div>
          <p className="text-sm font-bold text-slate-900">{o.orderNumber || `#${o._id.slice(-6)}`}</p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="text-xs font-medium text-slate-400">
              {new Date(o.createdAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
              })}
            </span>
            {o.shiprocket?.awbCode && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-indigo-50 border border-indigo-200 text-[10px] font-mono font-bold text-indigo-700" title={`Courier: ${o.shiprocket.courierName || 'Shiprocket'}`}>
                <Box className="h-2.5 w-2.5 text-indigo-600" /> {o.shiprocket.awbCode}
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (o) => (
        <div>
          <p className="text-sm font-semibold text-slate-800">{o.user?.name || o.shippingAddress?.fullName || 'Guest'}</p>
          <p className="text-xs font-medium text-slate-400">{o.user?.email || o.shippingAddress?.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'items',
      header: 'Items',
      render: (o) => (
        <span className="inline-flex items-center justify-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
          {o.items?.length || 0} item(s)
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      render: (o) => (
        <span className="font-bold text-slate-900">₹{o.total?.toLocaleString('en-IN')}</span>
      ),
    },
    {
      key: 'payment',
      header: 'Payment',
      render: (o) => (
        <span className="inline-flex items-center gap-1 rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-600">
          {o.paymentInfo?.provider?.toUpperCase() || 'COD'} · <span className="text-emerald-600">{o.paymentInfo?.status || 'paid'}</span>
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (o) => (
        <div className="flex flex-wrap items-center gap-1">
          <StatusBadge status={o.status} />
          {o.overdue && (
            <span className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700">
              Overdue{o.overdueDays > 0 ? ` · ${o.overdueDays}d` : ''}
            </span>
          )}
          {[...new Set((o.items || []).map((item) => item.returnStatus).filter(Boolean))].map((returnStatus) => (
            <span key={returnStatus} className="inline-flex items-center rounded-md border border-orange-200 bg-orange-50 px-2 py-1 text-[11px] font-bold capitalize text-orange-800">
              {returnStatus === 'refunded' ? 'Returned' : returnStatus.replace(/_/g, ' ')}
            </span>
          ))}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (o) => (
        <div className="flex justify-end">
          <Link
            to={`/orders/${o._id}`}
            className="inline-flex items-center justify-center rounded-md border border-indigo-200/70 bg-indigo-50/80 p-1.5 text-indigo-600 transition hover:bg-indigo-100 hover:text-indigo-700 hover:scale-105 active:scale-95"
            title="View Order Details"
          >
            <Eye className="h-4 w-4" />
          </Link>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Orders</h1>
          <p className="text-sm font-medium text-slate-500">Track and manage customer orders · {periodLabel}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {PERIODS.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
          <select
            value={payment}
            onChange={(e) => {
              setPayment(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {PAYMENTS.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard icon={ShoppingBag} tone="indigo" label="Orders" value={kpis?.orders ?? 0} subtext={periodLabel} />
        <StatCard icon={IndianRupee} tone="emerald" label="Revenue" value={`₹${(kpis?.revenue || 0).toLocaleString('en-IN')}`} subtext={`incl. ₹${(kpis?.gst || 0).toLocaleString('en-IN')} GST · paid & COD, after refunds`} />
        <StatCard icon={Receipt} tone="purple" label="Avg order" value={`₹${(kpis?.avgOrderValue || 0).toLocaleString('en-IN')}`} subtext={periodLabel} />
        <StatCard icon={CreditCard} tone="amber" label="Paid" value={kpis?.paid ?? 0} subtext={`${kpis?.pendingPayment ?? 0} payment pending`} />
        <StatCard icon={Truck} tone="rose" label="Delivered" value={kpis?.delivered ?? 0} subtext={periodLabel} />
      </div>

      <div className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-3.5 bg-slate-50/40 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_TABS.map((t) => (
              <button
                key={t.value}
                onClick={() => {
                  setTab(t.value);
                  setPage(1);
                }}
                className={`inline-flex items-center rounded-md px-3 py-1.5 text-xs font-bold transition ${
                  tab === t.value
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                }`}
              >
                {t.label}
                {t.value === 'overdue' && overdueCount > 0 && (
                  <span className={`ml-1.5 inline-flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-black ${
                    tab === 'overdue' ? 'bg-white text-slate-900' : 'bg-rose-600 text-white'
                  }`}>
                    {overdueCount}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search order # or customer…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-64 rounded-md border border-slate-200 py-1.5 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 bg-white"
            />
          </div>
        </div>

        <DataTable
          columns={columns}
          rows={items}
          loading={status === 'loading'}
          emptyLabel="No orders found"
          onRowClick={(o) => navigate(`/orders/${o._id}`)}
        />
        <Pagination {...pagination} page={page} onPageChange={setPage} />
      </div>
    </div>
  );
}
