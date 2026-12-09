import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Truck,
  RefreshCw,
  Search,
  Send,
  Tag,
  Calendar,
  FileText,
  Printer,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  Package,
  Plus,
  ExternalLink,
  X,
  RotateCcw,
  Settings,
  Navigation,
} from 'lucide-react';
import api from '../../../lib/axios';

const TABS = [
  { id: 'shipments', label: 'Shipments & Bulk Ops', icon: Package },
  { id: 'serviceability', label: 'Courier Rate Checker', icon: Navigation },
  { id: 'pickups', label: 'Pickup Locations', icon: MapPin },
  { id: 'ndr', label: 'NDR & Failed Deliveries', icon: AlertTriangle },
];

const FILTERS = [
  { id: 'all', label: 'All Orders' },
  { id: 'ready', label: 'Ready to Push', countKey: 'ready' },
  { id: 'pushed', label: 'Needs AWB', countKey: 'pushed' },
  { id: 'awb_assigned', label: 'AWB Assigned', countKey: 'awbAssigned' },
  { id: 'in_transit', label: 'In Transit', countKey: 'inTransit' },
  { id: 'delivered', label: 'Delivered', countKey: 'delivered' },
  { id: 'error', label: 'Errors', countKey: 'errors' },
];

const INITIAL_PICKUP_FORM = {
  pickup_location: '',
  name: '',
  email: '',
  phone: '',
  address: '',
  address_2: '',
  city: '',
  state: '',
  pin_code: '',
};

export default function ShiprocketDashboardPage() {
  const [activeTab, setActiveTab] = useState('shipments');
  const [config, setConfig] = useState(null);
  const [banner, setBanner] = useState({ type: '', text: '' });

  // Shipments state
  const [orders, setOrders] = useState([]);
  const [counts, setCounts] = useState({});
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [busyAction, setBusyAction] = useState('');

  // Courier picker modal state
  const [courierModal, setCourierModal] = useState(null);
  const [courierLoading, setCourierLoading] = useState(false);

  // Tracking modal state
  const [trackModal, setTrackModal] = useState(null);

  // Serviceability checker state
  const [rateForm, setRateForm] = useState({ deliveryPincode: '', pickupPincode: '', weight: '0.5', cod: '1' });
  const [rateResult, setRateResult] = useState(null);
  const [rateLoading, setRateLoading] = useState(false);

  // Pickup locations state
  const [pickups, setPickups] = useState([]);
  const [pickupsLoading, setPickupsLoading] = useState(false);
  const [pickupForm, setPickupForm] = useState(INITIAL_PICKUP_FORM);
  const [addingPickup, setAddingPickup] = useState(false);

  // NDR state
  const [ndrList, setNdrList] = useState([]);
  const [ndrLoading, setNdrLoading] = useState(false);

  const showBanner = (type, text) => setBanner({ type, text });

  const loadConfig = useCallback(async () => {
    try {
      const res = await api.get('/shiprocket/config', { skipLoader: true, skipErrorToast: true });
      const data = res.data?.data || res.data;
      setConfig(data);
      if (data?.senderPincode) {
        setRateForm((prev) => ({ ...prev, pickupPincode: prev.pickupPincode || data.senderPincode }));
      }
    } catch {
      // ignore
    }
  }, []);

  const loadOrders = useCallback(async (page = 1) => {
    try {
      setLoadingOrders(true);
      const res = await api.get('/shiprocket/orders', {
        params: { filter, search, page, limit: 20 },
      });
      const data = res.data?.data || res.data;
      setOrders(data.orders || []);
      setCounts(data.counts || {});
      setPagination(data.pagination || { page: 1, pages: 1, total: 0 });
      setSelectedIds([]);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to load Shiprocket orders');
    } finally {
      setLoadingOrders(false);
    }
  }, [filter, search]);

  const loadPickups = useCallback(async () => {
    try {
      setPickupsLoading(true);
      const res = await api.get('/shiprocket/pickup-locations');
      setPickups(res.data?.data || []);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to load pickup locations');
    } finally {
      setPickupsLoading(false);
    }
  }, []);

  const loadNdr = useCallback(async () => {
    try {
      setNdrLoading(true);
      const res = await api.get('/shiprocket/ndr');
      const data = res.data?.data || res.data;
      setNdrList(data.shipments || []);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to load NDR shipments');
    } finally {
      setNdrLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  useEffect(() => {
    if (activeTab === 'shipments') loadOrders(1);
    else if (activeTab === 'pickups') loadPickups();
    else if (activeTab === 'ndr') loadNdr();
  }, [activeTab, loadOrders, loadPickups, loadNdr]);

  const handleTestConnection = async () => {
    try {
      setBusyAction('test');
      const res = await api.post('/shiprocket/test-connection', {});
      showBanner('success', res.data?.message || 'Shiprocket connection verified!');
      loadConfig();
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Shiprocket connection test failed');
    } finally {
      setBusyAction('');
    }
  };

  const handleRowAction = async (orderId, action, body = {}) => {
    try {
      setBusyAction(`${orderId}:${action}`);
      if (action === 'label' || action === 'invoice' || action === 'manifest') {
        const res = await api.get(`/shiprocket/orders/${orderId}/${action}`);
        const d = res.data?.data || res.data;
        const url = d.labelUrl || d.invoiceUrl || d.manifestUrl;
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
        else showBanner('error', `No ${action} URL returned by Shiprocket`);
      } else if (action === 'track') {
        const res = await api.get(`/shiprocket/orders/${orderId}/track`);
        setTrackModal(res.data?.data || res.data);
      } else {
        const res = await api.post(`/shiprocket/orders/${orderId}/${action}`, body);
        showBanner('success', res.data?.message || `Action "${action}" completed`);
        loadOrders(pagination.page);
      }
    } catch (err) {
      showBanner('error', err.response?.data?.message || `Failed to run ${action}`);
    } finally {
      setBusyAction('');
    }
  };

  const handleOpenCourierPicker = async (order) => {
    setCourierModal({ order, couriers: [] });
    setCourierLoading(true);
    try {
      const weight = Math.max(0.5, (order.items?.reduce((s, i) => s + (i.quantity || 1), 0) || 1) * 0.5);
      const isCod = order.paymentInfo?.provider === 'cod' ? 1 : 0;
      const res = await api.get('/shiprocket/serviceability', {
        params: {
          deliveryPincode: order.shippingAddress?.pincode,
          pickupPincode: config?.senderPincode,
          cod: isCod,
          weight,
        },
      });
      const data = res.data?.data || res.data;
      setCourierModal({ order, couriers: data.couriers || [] });
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to fetch courier rates');
      setCourierModal(null);
    } finally {
      setCourierLoading(false);
    }
  };

  const handleBulkAction = async (action) => {
    if (selectedIds.length === 0) return;
    try {
      setBusyAction(`bulk:${action}`);
      const res = await api.post('/shiprocket/bulk-action', { action, orderIds: selectedIds });
      const data = res.data?.data || res.data;
      showBanner(
        data.failed > 0 ? 'error' : 'success',
        `Bulk ${action}: ${data.succeeded}/${data.total} succeeded${data.failed ? `, ${data.failed} failed` : ''}`
      );
      if (action === 'label' || action === 'manifest') {
        const urls = (data.results || [])
          .map((r) => r.data?.labelUrl || r.data?.manifestUrl)
          .filter(Boolean);
        urls.slice(0, 5).forEach((u) => window.open(u, '_blank', 'noopener,noreferrer'));
      }
      loadOrders(pagination.page);
    } catch (err) {
      showBanner('error', err.response?.data?.message || `Bulk ${action} failed`);
    } finally {
      setBusyAction('');
    }
  };

  const handleCheckRates = async (e) => {
    e.preventDefault();
    if (!rateForm.deliveryPincode.trim()) return;
    try {
      setRateLoading(true);
      const res = await api.get('/shiprocket/serviceability', { params: rateForm });
      setRateResult(res.data?.data || res.data);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Serviceability check failed');
    } finally {
      setRateLoading(false);
    }
  };

  const handleAddPickup = async (e) => {
    e.preventDefault();
    try {
      setAddingPickup(true);
      await api.post('/shiprocket/pickup-locations', pickupForm);
      showBanner('success', 'Pickup location added on Shiprocket');
      setPickupForm(INITIAL_PICKUP_FORM);
      loadPickups();
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to add pickup location');
    } finally {
      setAddingPickup(false);
    }
  };

  const handleNdrAction = async (awbCode, action) => {
    try {
      setBusyAction(`ndr:${awbCode}`);
      const res = await api.post(`/shiprocket/ndr/${awbCode}`, { action });
      showBanner('success', res.data?.message || `NDR ${action} submitted`);
      loadNdr();
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'NDR action failed');
    } finally {
      setBusyAction('');
    }
  };

  const toggleAll = () => {
    if (selectedIds.length === orders.length) setSelectedIds([]);
    else setSelectedIds(orders.map((o) => o._id));
  };

  const toggleOne = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Truck className="h-5 w-5 text-slate-700" />
            Shiprocket Logistics Dashboard
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage shipments, compare courier rates, assign AWBs, schedule pickups, and handle NDRs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
              config?.isEnabled ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${config?.isEnabled ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            {config?.isEnabled
              ? `Connected (${config.pickupLocation || 'Home'} · ${config.senderPincode || ''})`
              : 'Not Configured'}
          </span>

          <button
            onClick={handleTestConnection}
            disabled={busyAction === 'test'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busyAction === 'test' ? 'animate-spin' : ''}`} />
            Test Connection
          </button>

          <Link
            to="/settings/delivery"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Settings className="h-3.5 w-3.5" />
            Delivery Settings
          </Link>

          <a
            href="https://app.shiprocket.in/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            Shiprocket Web <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Status Banner */}
      {banner.text && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
            banner.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === 'error' ? <AlertTriangle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
            {banner.text}
          </span>
          <button onClick={() => setBanner({ type: '', text: '' })} className="p-0.5 hover:opacity-70">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                active ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SHIPMENTS */}
      {activeTab === 'shipments' && (
        <div className="space-y-4">
          {/* Filter Pills */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    filter === f.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                  {f.countKey && counts[f.countKey] !== undefined ? ` (${counts[f.countKey]})` : ''}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Order #, AWB, customer, pincode..."
                  className="w-60 rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-slate-400 focus:outline-none"
                />
              </div>
              <button
                onClick={() => loadOrders(pagination.page)}
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                title="Refresh"
              >
                <RefreshCw className={`h-4 w-4 ${loadingOrders ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Bulk Action Bar */}
          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-900 px-4 py-2.5 text-white">
              <span className="text-xs font-semibold">{selectedIds.length} order(s) selected</span>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => handleBulkAction('create')}
                  disabled={busyAction.startsWith('bulk:')}
                  className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-medium hover:bg-white/20"
                >
                  Push to Shiprocket
                </button>
                <button
                  onClick={() => handleBulkAction('assign-awb')}
                  disabled={busyAction.startsWith('bulk:')}
                  className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-medium hover:bg-white/20"
                >
                  Auto-Assign AWB
                </button>
                <button
                  onClick={() => handleBulkAction('pickup')}
                  disabled={busyAction.startsWith('bulk:')}
                  className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-medium hover:bg-white/20"
                >
                  Schedule Pickup
                </button>
                <button
                  onClick={() => handleBulkAction('label')}
                  disabled={busyAction.startsWith('bulk:')}
                  className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-medium hover:bg-white/20"
                >
                  Labels
                </button>
                <button
                  onClick={() => handleBulkAction('manifest')}
                  disabled={busyAction.startsWith('bulk:')}
                  className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-medium hover:bg-white/20"
                >
                  Manifests
                </button>
              </div>
            </div>
          )}

          {/* Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="p-3 w-8">
                    <input
                      type="checkbox"
                      checked={orders.length > 0 && selectedIds.length === orders.length}
                      onChange={toggleAll}
                    />
                  </th>
                  <th className="p-3">Order</th>
                  <th className="p-3">Customer &amp; Pincode</th>
                  <th className="p-3">Amount &amp; Mode</th>
                  <th className="p-3">Shiprocket IDs / AWB</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      {loadingOrders ? 'Loading shipments...' : 'No orders found for this filter.'}
                    </td>
                  </tr>
                ) : (
                  orders.map((o) => {
                    const sr = o.shiprocket || {};
                    const isCod = o.paymentInfo?.provider === 'cod';
                    return (
                      <tr key={o._id} className="hover:bg-slate-50/70">
                        <td className="p-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(o._id)}
                            onChange={() => toggleOne(o._id)}
                          />
                        </td>
                        <td className="p-3">
                          <Link to={`/orders/${o._id}`} className="font-semibold text-slate-900 hover:underline">
                            #{o.orderNumber}
                          </Link>
                          <div className="text-[11px] text-slate-400">
                            {new Date(o.createdAt).toLocaleDateString('en-IN')}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="font-medium text-slate-800">
                            {o.shippingAddress?.fullName || o.user?.name || 'Customer'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {o.shippingAddress?.city} · <span className="font-mono">{o.shippingAddress?.pincode}</span>
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="font-semibold text-slate-900">₹{Number(o.total || 0).toLocaleString('en-IN')}</div>
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              isCod ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {isCod ? 'COD' : o.paymentInfo?.status || 'Prepaid'}
                          </span>
                        </td>
                        <td className="p-3">
                          {sr.orderId ? (
                            <div className="space-y-0.5 font-mono text-[11px]">
                              <div>SR: {sr.orderId}</div>
                              {sr.awbCode ? (
                                <div className="text-emerald-700 font-semibold">
                                  AWB: {sr.awbCode} ({sr.courierName || 'Courier'})
                                </div>
                              ) : (
                                <div className="text-amber-600">No AWB assigned</div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">Not pushed</span>
                          )}
                          {sr.errorMessage && (
                            <div className="mt-1 text-[11px] text-rose-600 max-w-xs truncate" title={sr.errorMessage}>
                              {sr.errorMessage}
                            </div>
                          )}
                        </td>
                        <td className="p-3">
                          <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                            {sr.status || o.status}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {!sr.orderId ? (
                              <button
                                onClick={() => handleRowAction(o._id, 'create')}
                                disabled={busyAction === `${o._id}:create`}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                              >
                                <Send className="h-3 w-3" /> Push
                              </button>
                            ) : (
                              <>
                                {!sr.awbCode && (
                                  <button
                                    onClick={() => handleOpenCourierPicker(o)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-700"
                                  >
                                    <Tag className="h-3 w-3" /> Choose Courier &amp; AWB
                                  </button>
                                )}
                                {sr.awbCode && !sr.pickupScheduledDate && (
                                  <button
                                    onClick={() => handleRowAction(o._id, 'pickup')}
                                    disabled={busyAction === `${o._id}:pickup`}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                  >
                                    <Calendar className="h-3 w-3" /> Pickup
                                  </button>
                                )}
                                <button
                                  onClick={() => handleRowAction(o._id, 'label')}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50"
                                  title="Shipping Label"
                                >
                                  <Printer className="h-3 w-3" /> Label
                                </button>
                                <button
                                  onClick={() => handleRowAction(o._id, 'invoice')}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50"
                                  title="Invoice"
                                >
                                  <FileText className="h-3 w-3" /> Invoice
                                </button>
                                <button
                                  onClick={() => handleRowAction(o._id, 'track')}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50"
                                  title="Track Shipment"
                                >
                                  <Navigation className="h-3 w-3" /> Track
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination.pages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                Page {pagination.page} of {pagination.pages} ({pagination.total} orders)
              </span>
              <div className="flex gap-2">
                <button
                  disabled={pagination.page <= 1}
                  onClick={() => loadOrders(pagination.page - 1)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  disabled={pagination.page >= pagination.pages}
                  onClick={() => loadOrders(pagination.page + 1)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COURIER RATE CHECKER */}
      {activeTab === 'serviceability' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCheckRates}
            className="grid grid-cols-1 sm:grid-cols-5 gap-3 rounded-xl border border-slate-200 bg-white p-4"
          >
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Delivery Pincode</label>
              <input
                required
                value={rateForm.deliveryPincode}
                onChange={(e) => setRateForm({ ...rateForm, deliveryPincode: e.target.value })}
                placeholder="e.g. 110001"
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Pickup Pincode</label>
              <input
                value={rateForm.pickupPincode}
                onChange={(e) => setRateForm({ ...rateForm, pickupPincode: e.target.value })}
                placeholder="226010"
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Weight (kg)</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={rateForm.weight}
                onChange={(e) => setRateForm({ ...rateForm, weight: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Payment Mode</label>
              <select
                value={rateForm.cod}
                onChange={(e) => setRateForm({ ...rateForm, cod: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs bg-white"
              >
                <option value="1">COD</option>
                <option value="0">Prepaid</option>
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={rateLoading}
                className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {rateLoading ? 'Checking...' : 'Check Courier Rates'}
              </button>
            </div>
          </form>

          {rateResult && (
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 flex justify-between">
                <span>
                  {rateResult.serviceable ? 'Serviceable' : 'Not Serviceable'} ·{' '}
                  {(rateResult.couriers || []).length} courier(s) found (Source: {rateResult.source})
                </span>
                {rateResult.estimatedDays && <span>Fastest ETA: {rateResult.estimatedDays} days</span>}
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="p-3">Courier</th>
                    <th className="p-3">Rate (₹)</th>
                    <th className="p-3">ETA / Days</th>
                    <th className="p-3">Rating</th>
                    <th className="p-3">COD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(rateResult.couriers || []).map((c) => (
                    <tr key={c.id || c.courier_company_id}>
                      <td className="p-3 font-medium text-slate-800">{c.name || c.courier_name}</td>
                      <td className="p-3 font-semibold text-slate-900">₹{c.rate}</td>
                      <td className="p-3 text-slate-600">{c.estimatedDays || c.etd || '—'}</td>
                      <td className="p-3 text-slate-600">{c.rating ? `${c.rating} ★` : '—'}</td>
                      <td className="p-3">{c.codAvailable ? 'Yes' : 'No'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PICKUP LOCATIONS */}
      {activeTab === 'pickups' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Configured Shiprocket Pickup Locations</h2>
              <button onClick={loadPickups} className="text-xs text-slate-500 hover:text-slate-900">
                Refresh
              </button>
            </div>
            {pickupsLoading ? (
              <p className="text-xs text-slate-400">Loading pickup locations...</p>
            ) : pickups.length === 0 ? (
              <p className="text-xs text-slate-400">No pickup locations returned.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {pickups.map((p) => (
                  <div key={p.id || p.pickup_location} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between font-bold text-slate-900">
                      <span>{p.pickup_location}</span>
                      <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] text-emerald-700">
                        {p.status === 2 ? 'Active' : 'Configured'}
                      </span>
                    </div>
                    <p className="text-slate-600">
                      {p.address} {p.address_2}
                    </p>
                    <p className="text-slate-500">
                      {p.city}, {p.state} — <span className="font-mono">{p.pin_code}</span>
                    </p>
                    <p className="text-slate-500">
                      {p.name} · {p.phone}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleAddPickup} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Plus className="h-4 w-4" /> Add New Pickup Location
            </h2>
            {[
              ['pickup_location', 'Location Nickname (e.g. Warehouse2)'],
              ['name', 'Contact Name'],
              ['email', 'Email'],
              ['phone', '10-digit Phone'],
              ['address', 'Address Line 1'],
              ['city', 'City'],
              ['state', 'State'],
              ['pin_code', 'Pincode'],
            ].map(([key, label]) => (
              <div key={key}>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">{label}</label>
                <input
                  required
                  value={pickupForm[key]}
                  onChange={(e) => setPickupForm({ ...pickupForm, [key]: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
            ))}
            <button
              type="submit"
              disabled={addingPickup}
              className="w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {addingPickup ? 'Adding...' : 'Save Pickup Location'}
            </button>
          </form>
        </div>
      )}

      {/* TAB 4: NDR */}
      {activeTab === 'ndr' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
            <h2 className="text-xs font-bold uppercase text-slate-700">Non-Delivery Reports (NDR)</h2>
            <button onClick={loadNdr} className="text-xs font-medium text-slate-600 hover:text-slate-900">
              Refresh
            </button>
          </div>
          {ndrLoading ? (
            <p className="p-6 text-center text-xs text-slate-400">Loading NDR shipments...</p>
          ) : ndrList.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-400">No active NDR / failed delivery shipments.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="p-3">AWB</th>
                  <th className="p-3">Order ID</th>
                  <th className="p-3">Reason</th>
                  <th className="p-3">Attempts</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ndrList.map((n, idx) => {
                  const awb = n.awb_code || n.awb;
                  return (
                    <tr key={awb || idx}>
                      <td className="p-3 font-mono font-semibold">{awb}</td>
                      <td className="p-3">{n.order_id || n.channel_order_id || '—'}</td>
                      <td className="p-3 text-rose-700">{n.reason || n.ndr_reason || 'Delivery failed'}</td>
                      <td className="p-3">{n.attempts || 1}</td>
                      <td className="p-3 text-right space-x-2">
                        <button
                          onClick={() => handleNdrAction(awb, 're-attempt')}
                          disabled={busyAction === `ndr:${awb}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] text-white"
                        >
                          <RotateCcw className="h-3 w-3" /> Re-attempt
                        </button>
                        <button
                          onClick={() => handleNdrAction(awb, 'return')}
                          disabled={busyAction === `ndr:${awb}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] text-rose-700"
                        >
                          RTO Return
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* COURIER PICKER MODAL */}
      {courierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Select Courier for #{courierModal.order.orderNumber}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Delivering to {courierModal.order.shippingAddress?.pincode}
                </p>
              </div>
              <button onClick={() => setCourierModal(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto p-4">
              {courierLoading ? (
                <p className="py-8 text-center text-xs text-slate-400">Fetching live Shiprocket courier rates...</p>
              ) : courierModal.couriers.length === 0 ? (
                <div className="py-6 text-center space-y-3">
                  <p className="text-xs text-slate-500">No specific couriers returned. You can still auto-assign.</p>
                  <button
                    onClick={() => {
                      const id = courierModal.order._id;
                      setCourierModal(null);
                      handleRowAction(id, 'assign-awb');
                    }}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Auto-Assign Best Courier
                  </button>
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2">Courier</th>
                      <th className="py-2">Rate</th>
                      <th className="py-2">ETA</th>
                      <th className="py-2 text-right">Select</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {courierModal.couriers.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 font-medium text-slate-800">{c.name}</td>
                        <td className="py-2.5 font-semibold">₹{c.rate}</td>
                        <td className="py-2.5 text-slate-500">{c.estimatedDays || '—'}</td>
                        <td className="py-2.5 text-right">
                          <button
                            onClick={() => {
                              const id = courierModal.order._id;
                              setCourierModal(null);
                              handleRowAction(id, 'assign-awb', { courierId: c.id });
                            }}
                            className="rounded-lg bg-indigo-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                          >
                            Assign AWB
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TRACKING MODAL */}
      {trackModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900">
                Live Tracking · {trackModal.awbCode || 'Shipment'}
              </h3>
              <button onClick={() => setTrackModal(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="text-xs space-y-1 text-slate-600">
              <p>
                <strong>Status:</strong> {trackModal.currentStatus || trackModal.status || 'Unknown'}
              </p>
              <p>
                <strong>Courier:</strong> {trackModal.courierName || '—'}
              </p>
              {trackModal.trackingUrl && (
                <a
                  href={trackModal.trackingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                >
                  Open Shiprocket Tracking <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
            <div className="max-h-64 overflow-y-auto space-y-2 border-t border-slate-100 pt-2">
              {(trackModal.activities || []).length === 0 ? (
                <p className="text-xs text-slate-400">No tracking scan events yet.</p>
              ) : (
                trackModal.activities.map((a, i) => (
                  <div key={i} className="rounded-lg bg-slate-50 p-2 text-[11px]">
                    <div className="font-semibold text-slate-800">{a.activity || a.status}</div>
                    <div className="text-slate-500">
                      {a.location} · {a.date}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
