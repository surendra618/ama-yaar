import { useEffect, useState } from 'react';
import {
  Users,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Clock,
  ExternalLink,
  Wallet,
  DollarSign,
  TrendingUp,
  Percent,
  AlertCircle,
  Building2,
  ChevronRight,
  Star,
  X,
} from 'lucide-react';
import api from '../../../lib/axios';
import toast from '../../../utils/toast';
import socket from '../../../lib/socket';
import DataTable from '../../../components/DataTable';
import Pagination from '../../../components/Pagination';
import useSessionState from '../../../hooks/useSessionState';

export default function CreatorsListPage() {
  const [creators, setCreators] = useState([]);
  const [couponRequests, setCouponRequests] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [tab, setTab] = useSessionState('creators.tab', 'creators'); // 'creators' | 'payouts' | 'coupon_requests'
  const [statusFilter, setStatusFilter] = useSessionState('creators.status', 'all');
  const [search, setSearch] = useSessionState('creators.search', '');
  const [page, setPage] = useSessionState('creators.page', 1);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, pages: 1 });

  // Selected Creator detail modal
  const [selectedCreator, setSelectedCreator] = useState(null);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [couponReissuing, setCouponReissuing] = useState(false);
  const [couponToggling, setCouponToggling] = useState(false);
  const [pendingCouponRequests, setPendingCouponRequests] = useState(0);
  const [pendingPayoutRequests, setPendingPayoutRequests] = useState(0);
  const [latestPayoutRequest, setLatestPayoutRequest] = useState(null);
  const [actionError, setActionError] = useState('');

  // Products this creator is allowed to sell
  const [allProducts, setAllProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [featuredSaving, setFeaturedSaving] = useState(false);
  const [featuredSaved, setFeaturedSaved] = useState(false);
  const [pendingFeatured, setPendingFeatured] = useState([]);
  const [productStatMap, setProductStatMap] = useState({});

  const openCreatorModal = (c) => {
    setSelectedCreator({
      ...c,
      customerDiscountRate: c.customerDiscountRate ?? 10,
      couponUsageLimit:
        (c.couponRequestStatus === 'pending' && c.couponRequestedUses)
          ? c.couponRequestedUses
          : (c.couponUsageLimit || c.couponStatus?.usageLimit || 10),
    });
    setProductSearch('');
    setActionError('');
    setSettingsSaved(false);
    setPendingFeatured(Array.isArray(c.featuredProducts) ? c.featuredProducts : []);
    setFeaturedSaved(false);
    fetchAllProducts();
    fetchProductStats(c._id);
  };

  const fetchAllProducts = async () => {
    if (allProducts.length > 0) return;
    try {
      setProductsLoading(true);
      const collected = [];
      let page = 1;
      let pages = 1;
      while (page <= pages && page <= 5) {
        const res = await api.get('/products', { params: { limit: 100, page } });
        const batch = res.data?.data?.products || res.data?.data || [];
        collected.push(...(Array.isArray(batch) ? batch : []));
        pages = res.data?.data?.pagination?.pages || 1;
        page += 1;
      }
      setAllProducts(collected);
    } catch (err) {
      console.error('Failed to load products:', err.message);
    } finally {
      setProductsLoading(false);
    }
  };

  const fetchProductStats = async (creatorId) => {
    try {
      const res = await api.get(`/creators/admin/${creatorId}/product-stats`);
      const rows = res.data?.data?.products || [];
      const map = {};
      rows.forEach((row) => {
        map[row._id] = row;
      });
      setProductStatMap(map);
    } catch (err) {
      setProductStatMap({});
    }
  };

  const handleSaveFeatured = async () => {
    if (!selectedCreator) return;
    try {
      setFeaturedSaving(true);
      setFeaturedSaved(false);
      setActionError('');
      const ids = pendingFeatured
        .map((p) => p?._id || p)
        .filter(Boolean);
      await api.patch(`/creators/admin/${selectedCreator._id}/featured-products`, { productIds: ids });
      setSelectedCreator((prev) => ({ ...prev, featuredProducts: pendingFeatured }));
      setFeaturedSaved(true);
      fetchCreators();
    } catch (err) {
      setFeaturedSaved(false);
      setActionError(err.response?.data?.message || 'Failed to save featured products');
    } finally {
      setFeaturedSaving(false);
    }
  };

  const togglePending = (product) => {
    setFeaturedSaved(false);
    setPendingFeatured((prev) => {
      const exists = prev.some((p) => p._id === product._id);
      return exists ? prev.filter((p) => p._id !== product._id) : [...prev, product];
    });
  };

  // Selected Payout processing modal
  const [selectedPayout, setSelectedPayout] = useState(null);
  const [payoutStatus, setPayoutStatus] = useState('paid');
  const [paymentReference, setPaymentReference] = useState('');
  const [adminNotes, setAdminNotes] = useState('');

  const fetchCreators = async () => {
    try {
      setLoading(true);
      const res = await api.get('/creators/admin/list', {
        params: { status: statusFilter, search, page, limit: 15 },
      });
      setCreators(res.data?.data?.creators || []);
      const nextCoupon = res.data?.data?.pendingCouponRequests || 0;
      const nextPayout = res.data?.data?.pendingPayoutRequests || 0;
      setPendingCouponRequests(nextCoupon);
      setPendingPayoutRequests(nextPayout);
      setLatestPayoutRequest(res.data?.data?.latestPayoutRequest || null);
      window.dispatchEvent(new CustomEvent('ama-creator-counts', {
        detail: { pendingCouponRequests: nextCoupon, pendingPayoutRequests: nextPayout },
      }));
      setPagination(res.data?.data?.pagination || { page: 1, limit: 15, total: 0, pages: 1 });
    } catch (err) {
      console.error('Failed to load creators:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchPayouts = async () => {
    try {
      setLoading(true);
      const res = await api.get('/creators/admin/payouts', {
        params: { page, limit: 15 },
      });
      setPayouts(res.data?.data?.payouts || []);
      const nextPayout = res.data?.data?.pendingPayoutRequests || 0;
      const nextCoupon = res.data?.data?.pendingCouponRequests ?? pendingCouponRequests;
      setPendingPayoutRequests(nextPayout);
      if (res.data?.data?.pendingCouponRequests !== undefined) {
        setPendingCouponRequests(res.data.data.pendingCouponRequests);
      }
      setLatestPayoutRequest(res.data?.data?.latestPayoutRequest || null);
      window.dispatchEvent(new CustomEvent('ama-creator-counts', {
        detail: { pendingCouponRequests: nextCoupon, pendingPayoutRequests: nextPayout },
      }));
      setPagination(res.data?.data?.pagination || { page: 1, limit: 15, total: 0, pages: 1 });
    } catch (err) {
      console.error('Failed to load payouts:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchCouponRequests = async () => {
    try {
      setLoading(true);
      const res = await api.get('/creators/admin/list', {
        params: { status: 'coupon_requested', search, page, limit: 15 },
      });
      setCouponRequests(res.data?.data?.creators || []);
      const nextCoupon = res.data?.data?.pendingCouponRequests || 0;
      const nextPayout = res.data?.data?.pendingPayoutRequests || 0;
      setPendingCouponRequests(nextCoupon);
      setPendingPayoutRequests(nextPayout);
      setLatestPayoutRequest(res.data?.data?.latestPayoutRequest || null);
      window.dispatchEvent(new CustomEvent('ama-creator-counts', {
        detail: { pendingCouponRequests: nextCoupon, pendingPayoutRequests: nextPayout },
      }));
      setPagination(res.data?.data?.pagination || { page: 1, limit: 15, total: 0, pages: 1 });
    } catch (err) {
      console.error('Failed to load coupon requests:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (statusFilter === 'coupon_requested') {
      setStatusFilter('all');
      setTab('coupon_requests');
      return;
    }
    if (tab === 'creators') {
      fetchCreators();
    } else if (tab === 'coupon_requests') {
      fetchCouponRequests();
    } else {
      fetchPayouts();
    }
  }, [tab, statusFilter, search, page]);

  useEffect(() => {
    const onPayout = (data) => {
      const nextPayout = Number(data?.pendingCount) || 0;
      setPendingPayoutRequests(nextPayout);
      setLatestPayoutRequest({
        amount: data?.amount,
        status: 'requested',
        creator: { name: data?.name, creatorCode: data?.creatorCode },
      });
      if (tab === 'payouts') fetchPayouts();
    };
    const onCouponRequest = (data) => {
      const nextCoupon = Number(data?.pendingCount) || 0;
      setPendingCouponRequests(nextCoupon);
      if (tab === 'creators') fetchCreators();
      else if (tab === 'coupon_requests') fetchCouponRequests();
    };
    const onCountsUpdated = (data) => {
      if (data?.pendingCouponRequests !== undefined) setPendingCouponRequests(Number(data.pendingCouponRequests) || 0);
      if (data?.pendingPayoutRequests !== undefined) setPendingPayoutRequests(Number(data.pendingPayoutRequests) || 0);
    };
    const openPayouts = () => {
      setTab('payouts');
      setPage(1);
    };
    const openCouponRequests = () => {
      setTab('coupon_requests');
      setPage(1);
    };
    socket.on('payout_requested', onPayout);
    socket.on('coupon_requested', onCouponRequest);
    socket.on('creator_counts_updated', onCountsUpdated);
    window.addEventListener('ama-open-payouts', openPayouts);
    window.addEventListener('ama-open-coupon-requests', openCouponRequests);
    return () => {
      socket.off('payout_requested', onPayout);
      socket.off('coupon_requested', onCouponRequest);
      socket.off('creator_counts_updated', onCountsUpdated);
      window.removeEventListener('ama-open-payouts', openPayouts);
      window.removeEventListener('ama-open-coupon-requests', openCouponRequests);
    };
  }, [tab]);

  const handleSaveSettings = async () => {
    if (!selectedCreator) return;
    const commissionRate = Number(selectedCreator.commissionRate);
    const customerDiscountRate = Number(selectedCreator.customerDiscountRate);
    const couponUsageLimit = Number(selectedCreator.couponUsageLimit);
    const minPayoutAmount = Number(selectedCreator.minPayoutAmount ?? 500);
    if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 100) {
      setActionError('Commission rate must be between 0 and 100.');
      setSettingsSaved(false);
      return;
    }
    if (!Number.isFinite(customerDiscountRate) || customerDiscountRate < 0 || customerDiscountRate > 100) {
      setActionError('Customer discount must be between 0 and 100.');
      setSettingsSaved(false);
      return;
    }
    if (!Number.isInteger(couponUsageLimit) || couponUsageLimit < 1) {
      setActionError('Coupon uses must be a whole number of at least 1.');
      setSettingsSaved(false);
      return;
    }
    if (!Number.isFinite(minPayoutAmount) || minPayoutAmount < 1) {
      setActionError('Minimum payout must be at least ₹1.');
      setSettingsSaved(false);
      return;
    }

    try {
      setSettingsSaving(true);
      setActionError('');
      setSettingsSaved(false);
      const res = await api.patch(`/creators/admin/${selectedCreator._id}/settings`, {
        commissionRate,
        customerDiscountRate,
        couponUsageLimit,
        minPayoutAmount,
      });
      const saved = res.data?.data;
      if (saved) {
        setSelectedCreator((prev) => ({
          ...prev,
          commissionRate: saved.commissionRate,
          customerDiscountRate: saved.customerDiscountRate,
          couponUsageLimit: saved.couponUsageLimit,
          minPayoutAmount: saved.minPayoutAmount,
          couponRequestStatus: saved.couponRequestStatus || 'none',
          couponRequestReason: saved.couponRequestReason || '',
          couponRequestedUses: saved.couponRequestedUses ?? null,
          couponStatus: saved.couponStatus || prev.couponStatus,
        }));
      }
      setSettingsSaved(true);
      if (tab === 'coupon_requests') fetchCouponRequests();
      else fetchCreators();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to save creator settings.');
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleQuickApproveCoupon = async (creatorRow) => {
    if (!creatorRow?._id) return;
    const uses = Number(creatorRow.couponRequestedUses || creatorRow.couponUsageLimit || 10);
    const mode = creatorRow.couponStatus?.state === 'active' ? 'increase' : 'reissue';
    try {
      setCouponReissuing(true);
      await api.post(`/creators/admin/${creatorRow._id}/reissue-coupon`, {
        couponUsageLimit: uses,
        customerDiscountRate: Number(creatorRow.customerDiscountRate ?? 10),
        mode,
      });
      toast.success(
        mode === 'increase'
          ? creatorRow.couponRequestedExtraUses
            ? `Approved +${creatorRow.couponRequestedExtraUses} extra uses (${uses} total) for ${creatorRow.couponCode}`
            : `Approved ${uses} uses for ${creatorRow.couponCode}`
          : `Issued new coupon for ${creatorRow.name}`
      );
      if (tab === 'coupon_requests') fetchCouponRequests();
      else fetchCreators();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to approve coupon request.');
    } finally {
      setCouponReissuing(false);
    }
  };

  const handleReissueCoupon = async (mode = undefined) => {
    if (!selectedCreator) return;
    const couponUsageLimit = Number(selectedCreator.couponUsageLimit);
    if (!Number.isInteger(couponUsageLimit) || couponUsageLimit < 1) {
      setActionError('Coupon uses must be a whole number of at least 1.');
      return;
    }
    try {
      setCouponReissuing(true);
      setActionError('');
      const res = await api.post(`/creators/admin/${selectedCreator._id}/reissue-coupon`, {
        couponUsageLimit,
        customerDiscountRate: Number(selectedCreator.customerDiscountRate),
        ...(mode ? { mode } : {}),
      });
      const saved = res.data?.data || {};
      setSelectedCreator((prev) => ({
        ...prev,
        couponCode: saved.couponCode || prev.couponCode,
        couponUsageLimit: saved.couponUsageLimit || couponUsageLimit,
        customerDiscountRate: saved.customerDiscountRate ?? prev.customerDiscountRate,
        couponRequestStatus: 'none',
        couponRequestReason: '',
        couponRequestedUses: null,
        couponStatus: saved.couponStatus || { state: 'active', label: 'active', requestStatus: 'none' },
      }));
      if (tab === 'coupon_requests') fetchCouponRequests();
      else fetchCreators();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to update creator coupon.');
    } finally {
      setCouponReissuing(false);
    }
  };

  const handleToggleCreatorCoupon = async (creatorRow) => {
    const target = creatorRow || selectedCreator;
    if (!target?._id) return;
    const currentlyActive = target.couponStatus?.state === 'active';
    const nextActive = !currentlyActive;
    try {
      setCouponToggling(true);
      setActionError('');
      const res = await api.patch(`/creators/admin/${target._id}/coupon-status`, {
        isActive: nextActive,
      });
      const saved = res.data?.data || {};
      const nextStatus = saved.couponStatus || {
        ...target.couponStatus,
        state: nextActive ? 'active' : 'inactive',
        label: nextActive ? 'active' : 'inactive',
        isActive: nextActive,
      };
      if (selectedCreator?._id === target._id) {
        setSelectedCreator((prev) => ({
          ...prev,
          couponCode: saved.couponCode || prev.couponCode,
          couponStatus: nextStatus,
        }));
      }
      setCreators((prev) =>
        prev.map((row) =>
          row._id === target._id
            ? { ...row, couponCode: saved.couponCode || row.couponCode, couponStatus: nextStatus }
            : row
        )
      );
      setCouponRequests((prev) =>
        prev.map((row) =>
          row._id === target._id
            ? { ...row, couponCode: saved.couponCode || row.couponCode, couponStatus: nextStatus }
            : row
        )
      );
      toast.success(
        nextActive
          ? `Coupon ${saved.couponCode || target.couponCode || ''} activated`
          : `Coupon ${saved.couponCode || target.couponCode || ''} deactivated`
      );
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to update coupon status.';
      if (selectedCreator?._id === target._id) setActionError(msg);
      toast.error(msg);
    } finally {
      setCouponToggling(false);
    }
  };

  const handleRejectCouponRequest = async (creatorRow) => {
    const target = creatorRow || selectedCreator;
    if (!target?._id) return;
    try {
      setCouponReissuing(true);
      setActionError('');
      const res = await api.post(`/creators/admin/${target._id}/reject-coupon`, {});
      const saved = res.data?.data || {};
      if (selectedCreator?._id === target._id) {
        setSelectedCreator((prev) => ({
          ...prev,
          couponRequestStatus: 'none',
          couponRequestReason: '',
          couponRequestedUses: null,
          couponStatus: saved.couponStatus || { ...prev.couponStatus, requestStatus: 'none', requestedUses: null },
        }));
      }
      toast.success(`Coupon request declined for ${target.name} (creator account unchanged)`);
      if (tab === 'coupon_requests') fetchCouponRequests();
      else fetchCreators();
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to decline coupon request.';
      if (selectedCreator?._id === target._id) setActionError(msg);
      toast.error(msg);
    } finally {
      setCouponReissuing(false);
    }
  };

  const handleUpdateStatus = async (id, newStatus, reason = '') => {
    try {
      setStatusUpdating(true);
      setActionError('');
      await api.patch(`/creators/admin/${id}/status`, {
        status: newStatus,
        rejectionReason: reason,
        commissionRate: selectedCreator?.commissionRate,
        customerDiscountRate: selectedCreator?.customerDiscountRate,
        couponUsageLimit: selectedCreator?.couponUsageLimit,
      });
      setSelectedCreator(null);
      fetchCreators();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to update status.');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleProcessPayout = async (e) => {
    e.preventDefault();
    if (!selectedPayout) return;
    try {
      setStatusUpdating(true);
      await api.patch(`/creators/admin/payouts/${selectedPayout._id}`, {
        status: payoutStatus,
        paymentReference,
        adminNotes,
      });
      setSelectedPayout(null);
      setPaymentReference('');
      setAdminNotes('');
      fetchPayouts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to process payout.');
    } finally {
      setStatusUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Creators &amp; Affiliates</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage creator applications, commission rules, attributed conversions, and bank payouts.
          </p>
          {pendingCouponRequests > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {pendingCouponRequests > 0 && (
                <button
                  type="button"
                  onClick={() => { setTab('coupon_requests'); setPage(1); }}
                  className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800"
                >
                  {pendingCouponRequests} coupon request{pendingCouponRequests === 1 ? '' : 's'} waiting
                </button>
              )}
            </div>
          )}
        </div>

        {/* Tab Toggle */}
        <div className="flex flex-col items-stretch gap-2 sm:items-end">
          {pendingPayoutRequests > 0 && (
            <button
              type="button"
              onClick={() => { setTab('payouts'); setPage(1); }}
              className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-left shadow-xs"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white">
                <Wallet className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-[10px] font-black uppercase tracking-wide text-rose-700">
                  Payout request
                </span>
                <span className="block text-xs font-semibold text-rose-950">
                  {latestPayoutRequest?.creator?.name || 'A creator'} requested ₹{Number(latestPayoutRequest?.amount || 0).toLocaleString('en-IN')}
                  {pendingPayoutRequests > 1 ? ` · ${pendingPayoutRequests} waiting` : ''}
                </span>
              </span>
            </button>
          )}
        <div className="flex flex-wrap items-center rounded-xl bg-slate-100 p-1 border border-slate-200/80">
          <button
            onClick={() => { setTab('creators'); setPage(1); }}
            className={`inline-flex items-center rounded-lg px-4 py-1.5 text-xs font-bold transition ${
              tab === 'creators' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Creators &amp; Applications
          </button>
          <button
            onClick={() => { setTab('payouts'); setPage(1); }}
            className={`inline-flex items-center rounded-lg px-4 py-1.5 text-xs font-bold transition ${
              tab === 'payouts' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Payout Requests
            {pendingPayoutRequests > 0 && (
              <span className="ml-1.5 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-rose-600 px-1.5 text-[10px] font-black text-white">
                {pendingPayoutRequests}
              </span>
            )}
          </button>
          <button
            onClick={() => { setTab('coupon_requests'); setPage(1); }}
            className={`inline-flex items-center rounded-lg px-4 py-1.5 text-xs font-bold transition ${
              tab === 'coupon_requests' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Coupon Requests
            {pendingCouponRequests > 0 && (
              <span className="ml-1.5 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-amber-500 px-1.5 text-[10px] font-black text-white">
                {pendingCouponRequests}
              </span>
            )}
          </button>
        </div>
        </div>
      </div>

      {/* CREATORS TAB */}
      {tab === 'creators' && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-3 justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {[['all', 'all'], ['submitted', 'submitted'], ['approved', 'approved'], ['rejected', 'rejected'], ['suspended', 'suspended']].map(([st, label]) => (
                <button
                  key={st}
                  onClick={() => { setStatusFilter(st); setPage(1); }}
                  className={`inline-flex items-center rounded-lg px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition ${
                    statusFilter === st
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/60'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative sm:w-64">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, code, handle..."
                className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>
          </div>

          {/* Creators Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[10.5px] uppercase font-black text-slate-400 border-y border-slate-100">
                <tr>
                  <th className="py-3 px-3">Creator</th>
                  <th className="py-3 px-3">Handle &amp; Platform</th>
                  <th className="py-3 px-3">Codes</th>
                  <th className="py-3 px-3">Commission</th>
                  <th className="py-3 px-3">Sales / Orders</th>
                  <th className="py-3 px-3">Wallet Available</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {creators.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="py-8 text-center text-slate-400">
                      No creators found matching this filter.
                    </td>
                  </tr>
                ) : (
                  creators.map((c) => (
                    <tr key={c._id} className="hover:bg-slate-50/60 transition">
                      <td className="py-3 px-3 font-bold text-slate-900">
                        {c.name}
                        <span className="block text-[10px] font-normal text-slate-400">{c.email} &bull; {c.phone}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-bold text-slate-800">{c.primaryPlatform}</span>
                        <span className="block text-[10.5px] text-slate-500">{c.instagram || c.youtube || 'N/A'}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-mono font-bold text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded text-[10.5px]">
                          {c.creatorCode}
                        </span>
                        {c.couponCode && (
                          <span className="block font-mono text-[10px] text-amber-600 font-bold mt-0.5">
                            {c.couponCode}
                            {c.couponStatus?.usageLimit > 0 ? ` · ${c.couponStatus.usedCount || 0}/${c.couponStatus.usageLimit}` : ''}
                            {c.couponStatus?.state && c.couponStatus.state !== 'active' && (
                              <span className="ml-1 inline-block rounded bg-slate-200 px-1 py-0.2 text-[9px] uppercase text-slate-600">
                                {c.couponStatus.label || c.couponStatus.state}
                              </span>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-bold">
                        {c.commissionRate}%
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-bold text-slate-900">₹{(c.metrics?.sales || 0).toLocaleString('en-IN')}</span>
                        <span className="block text-[10px] text-slate-400">{c.metrics?.orders || 0} orders ({c.metrics?.clicks || 0} clicks)</span>
                      </td>
                      <td className="py-3 px-3 font-bold text-emerald-600">
                        ₹{(c.wallet?.available || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          c.status === 'approved' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                          c.status === 'submitted' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                          'bg-slate-100 text-slate-600'
                        }`}>
                          {c.status}
                        </span>
                        {c.couponRequestStatus === 'pending' && (
                          <span className="mt-1 block w-fit px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">
                            Coupon pending
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          onClick={() => openCreatorModal(c)}
                          className="rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-1 text-[11px] font-bold uppercase transition"
                        >
                          Manage
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            page={page}
            pages={pagination.pages}
            total={pagination.total}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* COUPON REQUESTS TAB */}
      {tab === 'coupon_requests' && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Pending Coupon &amp; Uses Requests</h2>
              <p className="text-[11px] text-slate-500">
                Creators who requested more coupon uses or a new audience coupon from their dashboard.
              </p>
            </div>
            <div className="relative sm:w-64">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search creator or coupon..."
                className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[10.5px] uppercase font-black text-slate-400 border-y border-slate-100">
                <tr>
                  <th className="py-3 px-3">Requested At</th>
                  <th className="py-3 px-3">Creator Details</th>
                  <th className="py-3 px-3">Current Coupon</th>
                  <th className="py-3 px-3">Requested Uses &amp; Note</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {couponRequests.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="py-8 text-center text-slate-400">
                      No pending coupon requests right now.
                    </td>
                  </tr>
                ) : (
                  couponRequests.map((c) => {
                    const isActive = c.couponStatus?.state === 'active';
                    const targetUses = c.couponRequestedUses || c.couponUsageLimit || 10;
                    return (
                      <tr key={c._id} className="hover:bg-slate-50/60 transition">
                        <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                          {c.couponRequestedAt ? new Date(c.couponRequestedAt).toLocaleString() : '—'}
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-bold text-slate-900">{c.name}</span>
                          <span className="block text-[10px] text-slate-500">
                            {c.email} &bull; {c.phone}
                          </span>
                          <span className="mt-0.5 inline-block text-[10px] text-slate-500">
                            {c.primaryPlatform}: {c.instagram || c.youtube || 'N/A'} &bull;{' '}
                            <span className="font-mono font-bold text-slate-700">{c.creatorCode}</span>
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-mono font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded text-[10.5px]">
                            {c.couponCode || 'Not issued'}
                          </span>
                          <span className="block text-[10px] text-slate-500 mt-1">
                            {c.couponStatus?.usedCount || 0} / {c.couponStatus?.usageLimit || c.couponUsageLimit || 0} uses &bull; {c.customerDiscountRate ?? 10}% off
                          </span>
                          <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wider ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}>
                            {c.couponStatus?.label || c.couponStatus?.state || 'pending'}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10.5px] font-black text-indigo-700">
                            {c.couponRequestedExtraUses
                              ? `+${c.couponRequestedExtraUses} extra (${targetUses} total)`
                              : `${targetUses} total uses requested`}
                          </span>
                          {c.couponRequestReason && (
                            <p className="mt-1 text-[11px] text-slate-600 max-w-xs">{c.couponRequestReason}</p>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={couponReissuing}
                              onClick={() => handleQuickApproveCoupon(c)}
                              className="rounded-lg bg-slate-900 hover:bg-black text-white px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider transition disabled:opacity-50"
                            >
                              {isActive
                                ? `Approve (${c.couponRequestedExtraUses ? `+${c.couponRequestedExtraUses}` : targetUses})`
                                : 'Issue New'}
                            </button>
                            <button
                              type="button"
                              disabled={couponReissuing}
                              onClick={() => handleRejectCouponRequest(c)}
                              className="rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider transition disabled:opacity-50"
                            >
                              Reject Request
                            </button>
                            <button
                              type="button"
                              onClick={() => openCreatorModal(c)}
                              className="rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-1.5 text-[11px] font-bold uppercase transition"
                            >
                              Manage
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            page={page}
            pages={pagination.pages}
            total={pagination.total}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* PAYOUTS TAB */}
      {tab === 'payouts' && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[10.5px] uppercase font-black text-slate-400 border-y border-slate-100">
                <tr>
                  <th className="py-3 px-3">Requested At</th>
                  <th className="py-3 px-3">Creator</th>
                  <th className="py-3 px-3">Amount</th>
                  <th className="py-3 px-3">Bank / UPI Destination</th>
                  <th className="py-3 px-3">Reference</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {payouts.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="py-8 text-center text-slate-400">
                      No payout requests found.
                    </td>
                  </tr>
                ) : (
                  payouts.map((p) => (
                    <tr key={p._id} className="hover:bg-slate-50/60 transition">
                      <td className="py-3 px-3 text-slate-500">
                        {new Date(p.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-900">
                        {p.creator?.name}
                        <span className="block text-[10px] text-slate-400 font-mono">{p.creator?.creatorCode}</span>
                      </td>
                      <td className="py-3 px-3 font-black text-sm text-slate-900">
                        ₹{p.amount?.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3">
                        {p.bankDetails?.upiId ? (
                          <span className="font-mono text-indigo-600 font-bold">UPI: {p.bankDetails.upiId}</span>
                        ) : (
                          <div>
                            <span className="font-mono text-slate-800 font-bold block">{p.bankDetails?.accountNumber}</span>
                            <span className="text-[10px] text-slate-400">{p.bankDetails?.bankName} ({p.bankDetails?.ifscCode})</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-[10.5px] text-slate-500">
                        {p.paymentReference || '—'}
                      </td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          p.status === 'paid' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                          p.status === 'requested' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                          'bg-slate-100 text-slate-600'
                        }`}>
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        {p.status === 'requested' && (
                          <button
                            onClick={() => setSelectedPayout(p)}
                            className="rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-3 py-1 text-[11px] font-bold uppercase transition"
                          >
                            Process
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Creator Detail / Review Modal */}
      {selectedCreator && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="creator-settings-scroll max-w-xl w-full max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Creator Application &amp; Settings</h3>
                <p className="text-xs text-slate-500">Review creator profile and customize commission rates.</p>
              </div>
              <button
                onClick={() => setSelectedCreator(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                ✕
              </button>
            </div>

            {actionError && (
              <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 p-3 rounded-xl">{actionError}</p>
            )}

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Name</span>
                <span className="font-bold text-slate-900">{selectedCreator.name}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Contact</span>
                <span className="font-medium text-slate-700">{selectedCreator.email} | {selectedCreator.phone}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Social Handle</span>
                <span className="font-bold text-slate-900">{selectedCreator.instagram || selectedCreator.youtube || 'N/A'}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Followers</span>
                <span className="font-bold text-slate-900">{(selectedCreator.followerCount || 0).toLocaleString()}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Referral Code</span>
                <span className="font-mono font-bold text-slate-900">{selectedCreator.creatorCode}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Discount Coupon</span>
                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                  <span className="font-mono font-bold text-amber-600">{selectedCreator.couponCode || 'Not set'}</span>
                  {selectedCreator.couponCode && (() => {
                    const isCouponActive = selectedCreator.couponStatus?.state === 'active';
                    const canActivate = selectedCreator.status === 'approved';
                    const disabled = couponToggling || (!isCouponActive && !canActivate);
                    return (
                      <button
                        type="button"
                        onClick={() => handleToggleCreatorCoupon(selectedCreator)}
                        disabled={disabled}
                        title={
                          !isCouponActive && !canActivate
                            ? 'Approve creator before activating coupon'
                            : isCouponActive
                            ? 'Click to deactivate this coupon only'
                            : 'Click to activate this coupon'
                        }
                        className="inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <span
                          className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                            isCouponActive ? 'bg-emerald-600' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ease-in-out ${
                              isCouponActive ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase border ${
                            isCouponActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                          }`}
                        >
                          {couponToggling ? 'Saving...' : isCouponActive ? 'Active' : selectedCreator.couponStatus?.label || 'Inactive'}
                        </span>
                      </button>
                    );
                  })()}
                </div>
                <span className="block text-[10px] font-bold uppercase text-slate-400 mt-1">
                  {selectedCreator.couponStatus?.usageLimit > 0
                    ? `${selectedCreator.couponStatus.usedCount || 0}/${selectedCreator.couponStatus.usageLimit} uses`
                    : 'No usage limit set'}
                </span>
              </div>
            </div>

            {(selectedCreator.couponRequestStatus === 'pending' || (selectedCreator.couponStatus && selectedCreator.couponStatus.state !== 'active')) && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2">
                <p className="text-xs font-bold text-amber-900">
                  {selectedCreator.couponStatus?.state === 'active'
                    ? `Coupon uses increase requested${
                        selectedCreator.couponRequestedExtraUses
                          ? ` (+${selectedCreator.couponRequestedExtraUses} extra → ${selectedCreator.couponRequestedUses} total)`
                          : selectedCreator.couponRequestedUses
                          ? ` (${selectedCreator.couponRequestedUses} total uses)`
                          : ''
                      }`
                    : `Coupon is ${selectedCreator.couponStatus?.label || selectedCreator.couponRequestReason || 'unavailable'}`}
                  {selectedCreator.couponRequestStatus === 'pending' ? ' · Request pending' : ''}
                </p>
                <p className="text-[11px] text-amber-800">
                  {selectedCreator.couponRequestStatus === 'pending'
                    ? selectedCreator.couponStatus?.state === 'active'
                      ? `${selectedCreator.name} requested to increase uses on ${selectedCreator.couponCode}${selectedCreator.couponRequestedUses ? ` to ${selectedCreator.couponRequestedUses}` : ''}${selectedCreator.couponRequestReason ? ` ("${selectedCreator.couponRequestReason}")` : ''}.`
                      : `${selectedCreator.name} asked for a new coupon${selectedCreator.couponRequestedUses ? ` (${selectedCreator.couponRequestedUses} uses)` : ''}${selectedCreator.couponRequestedAt ? ` on ${new Date(selectedCreator.couponRequestedAt).toLocaleString()}` : ''}. Approving creates a new code with the coupon uses below.`
                    : 'This code cannot be used at checkout. Issuing a coupon creates a new code with the coupon uses below.'}
                </p>
                {(selectedCreator.status === 'approved' || selectedCreator.couponRequestStatus === 'pending') && (
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedCreator.status === 'approved' && (
                      <button
                        type="button"
                        disabled={couponReissuing}
                        onClick={() => handleReissueCoupon(selectedCreator.couponStatus?.state === 'active' ? 'increase' : 'reissue')}
                        className="rounded-lg bg-slate-900 hover:bg-black text-white px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider disabled:opacity-50"
                      >
                        {couponReissuing
                          ? 'Updating...'
                          : selectedCreator.couponStatus?.state === 'active'
                          ? `Approve & set ${selectedCreator.couponUsageLimit || 10} uses`
                          : 'Approve new coupon'}
                      </button>
                    )}
                    {selectedCreator.status === 'approved' && selectedCreator.couponStatus?.state === 'active' && (
                      <button
                        type="button"
                        disabled={couponReissuing}
                        onClick={() => handleReissueCoupon('reissue')}
                        className="rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider disabled:opacity-50"
                      >
                        Issue new code instead
                      </button>
                    )}
                    {selectedCreator.couponRequestStatus === 'pending' && (
                      <button
                        type="button"
                        disabled={couponReissuing}
                        onClick={() => handleRejectCouponRequest(selectedCreator)}
                        className="rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider disabled:opacity-50"
                      >
                        Reject Coupon Request
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {selectedCreator.bio && (
              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 border border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Creator Bio / Pitch:</span>
                {selectedCreator.bio}
              </div>
            )}

            {/* Commission Settings Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Commission Rate (%)</label>
                <input
                  type="number"
                  value={selectedCreator.commissionRate ?? 10}
                  onChange={(e) => {
                    setSettingsSaved(false);
                    setSelectedCreator({ ...selectedCreator, commissionRate: Number(e.target.value) });
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Customer Discount (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={selectedCreator.customerDiscountRate ?? 10}
                  onChange={(e) => {
                    setSettingsSaved(false);
                    setSelectedCreator({ ...selectedCreator, customerDiscountRate: Number(e.target.value) });
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Coupon uses</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={selectedCreator.couponUsageLimit ?? 10}
                  onChange={(e) => {
                    setSettingsSaved(false);
                    setSelectedCreator({ ...selectedCreator, couponUsageLimit: Number(e.target.value) });
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Minimum payout (₹)</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={selectedCreator.minPayoutAmount ?? 500}
                  onChange={(e) => {
                    setSettingsSaved(false);
                    setSelectedCreator({ ...selectedCreator, minPayoutAmount: Number(e.target.value) });
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-800"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[10px] text-slate-400">
                {selectedCreator.status === 'approved'
                  ? 'Update saves commission, discount, coupon uses, and the minimum payout this creator sees.'
                  : 'Update saves these rates. They apply when this creator is approved.'}
              </p>
              <button
                type="button"
                disabled={settingsSaving}
                onClick={handleSaveSettings}
                className="shrink-0 rounded-xl bg-slate-900 hover:bg-black text-white px-4 py-2 text-xs font-bold uppercase tracking-wider transition disabled:opacity-50"
              >
                {settingsSaving ? 'Updating...' : settingsSaved ? 'Updated' : 'Update'}
              </button>
            </div>

            {/* Products this creator can sell */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                    <Star className="h-3.5 w-3.5 text-amber-500" />
                    Products this creator can sell ({pendingFeatured.length})
                  </span>
                  <p className="text-[10px] text-slate-400">
                    Check a product to assign it. Uncheck to remove it. Each product keeps its own sales record.
                  </p>
                </div>
                <span className="shrink-0 text-[11px] font-bold text-slate-500">
                  {featuredSaved ? 'Saved' : `${pendingFeatured.length} selected`}
                </span>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search products..."
                      className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-slate-900"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const visible = allProducts.filter((p) => !productSearch || p.name?.toLowerCase().includes(productSearch.toLowerCase()));
                      const visibleIds = new Set(visible.map((p) => p._id));
                      const allChecked = visible.length > 0 && visible.every((p) => pendingFeatured.some((item) => item._id === p._id));
                      setFeaturedSaved(false);
                      if (allChecked) {
                        setPendingFeatured((prev) => prev.filter((p) => !visibleIds.has(p._id)));
                      } else {
                        setPendingFeatured((prev) => {
                          const ids = new Set(prev.map((p) => p._id));
                          return [...prev, ...visible.filter((p) => !ids.has(p._id))];
                        });
                      }
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
                  >
                    Toggle shown
                  </button>
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                  {productsLoading ? (
                    <p className="p-3 text-center text-[11px] text-slate-400">Loading products...</p>
                  ) : (
                    [...allProducts]
                      .filter((p) => !productSearch || p.name?.toLowerCase().includes(productSearch.toLowerCase()))
                      .sort((a, b) => {
                        const aOn = pendingFeatured.some((item) => item._id === a._id);
                        const bOn = pendingFeatured.some((item) => item._id === b._id);
                        if (aOn !== bOn) return aOn ? -1 : 1;
                        return String(a.name || '').localeCompare(String(b.name || ''));
                      })
                      .map((p) => {
                        const isAssigned = pendingFeatured.some((item) => item._id === p._id);
                        const stat = productStatMap[p._id];
                        return (
                          <label
                            key={p._id}
                            className={`flex items-center gap-2 px-3 py-2 text-xs cursor-pointer ${
                              isAssigned ? 'bg-amber-50/80 text-slate-900' : 'hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isAssigned}
                              onChange={() => togglePending(p)}
                              className="h-3.5 w-3.5 accent-slate-900"
                            />
                            <span className="truncate flex-1">{p.name}</span>
                            <span className="shrink-0 text-[11px] text-slate-400">₹{p.price}</span>
                            <span className="shrink-0 w-28 text-right text-[10px] text-slate-500">
                              {stat?.orders ? `${stat.orders} orders · ₹${stat.sales}` : 'No sales yet'}
                            </span>
                          </label>
                        );
                      })
                  )}
                </div>
                <div className="flex items-center justify-between gap-3 pt-1">
                  <p className="text-[10px] text-slate-400">
                    {featuredSaved
                      ? 'Assigned products saved for this creator.'
                      : 'Select products, then save to assign them.'}
                  </p>
                  <button
                    type="button"
                    disabled={featuredSaving}
                    onClick={handleSaveFeatured}
                    className="shrink-0 rounded-xl bg-slate-900 hover:bg-black text-white px-4 py-2 text-xs font-bold uppercase tracking-wider transition disabled:opacity-50"
                  >
                    {featuredSaving ? 'Saving...' : featuredSaved ? 'Saved' : 'Save products'}
                  </button>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2 justify-end pt-3 border-t border-slate-100">
              {selectedCreator.status !== 'approved' && (
                <button
                  type="button"
                  disabled={statusUpdating}
                  onClick={() => handleUpdateStatus(selectedCreator._id, 'approved')}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 text-xs font-bold uppercase tracking-wider transition"
                >
                  Approve Creator &amp; Activate Coupon
                </button>
              )}
              {selectedCreator.status !== 'approved' && selectedCreator.status !== 'rejected' && (
                <button
                  type="button"
                  disabled={statusUpdating}
                  onClick={() => handleUpdateStatus(selectedCreator._id, 'rejected', 'Did not meet content criteria')}
                  className="rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 px-4 py-2 text-xs font-bold uppercase tracking-wider transition"
                >
                  Reject Application
                </button>
              )}
              {selectedCreator.status === 'approved' && (
                <button
                  type="button"
                  disabled={statusUpdating}
                  onClick={() => handleUpdateStatus(selectedCreator._id, 'suspended')}
                  className="rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 px-4 py-2 text-xs font-bold uppercase tracking-wider transition"
                >
                  Suspend Creator
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Payout Processing Modal */}
      {selectedPayout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="max-w-md w-full rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Process Payout Transfer</h3>
            <p className="text-xs text-slate-500">
              Transfer <strong className="text-slate-900">₹{selectedPayout.amount}</strong> to{' '}
              <strong className="text-slate-900">{selectedPayout.creator?.name}</strong>.
            </p>

            <form onSubmit={handleProcessPayout} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
                <select
                  value={payoutStatus}
                  onChange={(e) => setPayoutStatus(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 p-2.5 text-xs font-bold text-slate-900"
                >
                  <option value="paid">Paid / Transferred</option>
                  <option value="rejected">Reject / Return to Balance</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Bank UTR / Transaction Reference *</label>
                <input
                  type="text"
                  required={payoutStatus === 'paid'}
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="e.g. UTR128490218402"
                  className="w-full rounded-xl border border-slate-200 p-2.5 text-xs font-mono font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Admin Notes (Optional)</label>
                <input
                  type="text"
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="Notes for record"
                  className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-900"
                />
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedPayout(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={statusUpdating}
                  className="rounded-xl bg-slate-900 hover:bg-black text-white px-5 py-2 text-xs font-bold uppercase tracking-wider transition"
                >
                  Confirm Payout
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
