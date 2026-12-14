import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  Sparkles,
  TrendingUp,
  Percent,
  Wallet,
  Copy,
  Check,
  Share2,
  ExternalLink,
  Clock,
  ArrowUpRight,
  Package,
  AlertCircle,
  Building2,
  QrCode,
  DollarSign,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Eye,
} from 'lucide-react';
import api from '../../../lib/axios';
import Loader from '../../../components/Loader';
import { getMediaUrl } from '../../../utils/mediaUrl';

export default function CreatorDashboardPage() {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useSelector((state) => state.auth || {});

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [couponRequesting, setCouponRequesting] = useState(false);
  const [couponRequestError, setCouponRequestError] = useState('');
  const [couponRequestSuccess, setCouponRequestSuccess] = useState('');
  const [showUsesRequestForm, setShowUsesRequestForm] = useState(false);
  const [requestedUsesInput, setRequestedUsesInput] = useState('');
  const [requestedUsesReason, setRequestedUsesReason] = useState('');
  const INITIAL_VISIBLE_PRODUCTS = 6;
  const VISIBLE_PRODUCTS_STEP = 6;
  const [visibleProductCount, setVisibleProductCount] = useState(INITIAL_VISIBLE_PRODUCTS);

  // Payout Request State
  const [payoutModalOpen, setPayoutModalOpen] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutSubmitting, setPayoutSubmitting] = useState(false);
  const [payoutMsg, setPayoutMsg] = useState('');

  // Bank Form State
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [bankForm, setBankForm] = useState({
    accountHolderName: '',
    accountNumber: '',
    ifscCode: '',
    bankName: '',
    upiId: '',
  });

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const res = await api.get('/creators/dashboard');
      setData(res.data?.data);
      if (res.data?.data?.creator?.bankDetails) {
        setBankForm(res.data.data.creator.bankDetails);
      }
    } catch (err) {
      if (err.response?.status === 404) {
        navigate('/pages/creator-application');
        return;
      }
      setErrorMsg(err.response?.data?.message || err.message || 'Failed to load Creator Studio.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchDashboard();
    }
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4 py-16 bg-black text-white">
        <div className="max-w-md w-full rounded-3xl border border-neutral-800 bg-neutral-900/80 p-8 text-center space-y-5">
          <div className="h-16 w-16 rounded-full bg-neutral-800 text-white flex items-center justify-center mx-auto">
            <Sparkles className="h-8 w-8 text-amber-400" />
          </div>
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
              Amayaar Creator Studio
            </span>
            <h2 className="text-2xl font-black uppercase tracking-tight text-white mt-1">
              Creator Login Required
            </h2>
            <p className="text-xs text-neutral-400 mt-2 leading-relaxed">
              Sign in with your creator account to access your live links, coupon codes, audience analytics, and commission wallet.
            </p>
          </div>
          <div className="space-y-3 pt-2">
            <Link
              to="/creator/login"
              className="w-full inline-flex items-center justify-center rounded-xl bg-white text-black py-3.5 text-xs font-black uppercase tracking-wider hover:bg-neutral-200 transition active:scale-98 shadow-lg"
            >
              Sign In to Creator Studio
            </Link>
            <Link
              to="/pages/creator-application"
              className="w-full inline-flex items-center justify-center rounded-xl border border-neutral-700 bg-neutral-900/60 py-3 text-xs font-bold uppercase tracking-wider text-neutral-300 hover:text-white hover:bg-neutral-800 transition"
            >
              Apply as a Creator
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return <Loader size="lg" label="Loading Creator Studio..." minHeight="min-h-[70vh]" />;
  }

  const creator = data?.creator;
  const stats = data?.stats || {};
  const wallet = data?.wallet || {};
  const minPayoutAmount = Number(data?.minPayoutAmount) > 0 ? Number(data.minPayoutAmount) : 500;
  const transactions = data?.transactions || [];
  const payouts = data?.payouts || [];
  const featuredProducts = data?.featuredProducts || [];
  const sellableProducts = data?.sellableProducts || data?.promoProducts || [];
  const visibleProducts = sellableProducts.slice(0, visibleProductCount);
  const remainingProducts = Math.max(0, sellableProducts.length - visibleProducts.length);
  const hasAssignedProducts = featuredProducts.length > 0;

  const storeOrigin = window.location.origin;
  const primaryRefLink = `${storeOrigin}?ref=${creator?.creatorCode || ''}`;

  const copyToClipboard = (text, type) => {
    navigator.clipboard.writeText(text);
    if (type === 'link') {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } else {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    }
  };

  const couponStatus = data?.couponStatus || { state: 'active', requestStatus: 'none' };
  const couponNeedsRequest = creator?.status === 'approved' && couponStatus.state && couponStatus.state !== 'active';
  const couponRequestPending = couponStatus.requestStatus === 'pending';

  const handleRequestCoupon = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    try {
      setCouponRequesting(true);
      setCouponRequestError('');
      setCouponRequestSuccess('');
      const payload = {};
      if (String(requestedUsesInput).trim() !== '') {
        if (!couponNeedsRequest) {
          payload.extraUses = Number(requestedUsesInput);
        } else {
          payload.requestedUses = Number(requestedUsesInput);
        }
      }
      if (requestedUsesReason.trim()) {
        payload.reason = requestedUsesReason.trim();
      }
      const res = await api.post('/creators/coupon-request', payload);
      setData((prev) => ({
        ...prev,
        couponStatus: res.data?.data?.couponStatus || prev?.couponStatus,
      }));
      setShowUsesRequestForm(false);
      setRequestedUsesInput('');
      setRequestedUsesReason('');
      setCouponRequestSuccess('Request sent to admin!');
    } catch (err) {
      setCouponRequestError(err.response?.data?.message || 'Failed to request a coupon.');
    } finally {
      setCouponRequesting(false);
    }
  };

  const openUsesRequestForm = () => {
    setRequestedUsesInput('5');
    setRequestedUsesReason('');
    setCouponRequestError('');
    setCouponRequestSuccess('');
    setShowUsesRequestForm(true);
  };

  const handleSaveBank = async (e) => {
    e.preventDefault();
    try {
      await api.put('/creators/bank-details', bankForm);
      setBankModalOpen(false);
      fetchDashboard();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save bank details.');
    }
  };

  const handleRequestPayout = async (e) => {
    e.preventDefault();
    setPayoutMsg('');
    try {
      setPayoutSubmitting(true);
      await api.post('/creators/payout-request', { amount: Number(payoutAmount) });
      setPayoutModalOpen(false);
      setPayoutAmount('');
      fetchDashboard();
    } catch (err) {
      setPayoutMsg(err.response?.data?.message || 'Failed to request payout.');
    } finally {
      setPayoutSubmitting(false);
    }
  };

  if (errorMsg && !creator) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4 py-16 bg-black text-white">
        <div className="max-w-md w-full rounded-2xl border border-neutral-800 bg-neutral-900/80 p-7 text-center space-y-4">
          <AlertCircle className="h-8 w-8 text-rose-400 mx-auto" />
          <h2 className="text-lg font-bold text-white">Unable to Load Creator Studio</h2>
          <p className="text-xs text-neutral-400">{errorMsg}</p>
          <button
            type="button"
            onClick={fetchDashboard}
            className="inline-flex items-center justify-center rounded-lg bg-white text-black px-5 py-2.5 text-xs font-bold hover:bg-neutral-200 transition cursor-pointer"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  const isApproved = creator?.status === 'approved';
  const isRejected = creator?.status === 'rejected';
  const isSuspended = creator?.status === 'suspended';
  const isPendingReview = !isApproved && !isRejected && !isSuspended;

  const statusBadgeClass = isApproved
    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
    : isRejected || isSuspended
      ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
      : 'bg-amber-500/20 text-amber-400 border border-amber-500/40';

  const statusLabel =
    creator?.status === 'under_review'
      ? 'Under Review'
      : creator?.status === 'submitted'
        ? 'Pending Review'
        : creator?.status;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white py-8 sm:py-10 px-4 sm:px-6 lg:px-12 selection:bg-white selection:text-black">
      <div className="max-w-6xl mx-auto space-y-6">

        {/* Top Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800/80 pb-5">
          <div>
            <div className="flex items-center gap-2.5 text-xs text-neutral-400">
              <span className="font-medium">Creator Studio</span>
              <span className="text-neutral-700">/</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-neutral-200">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${isApproved
                    ? 'bg-emerald-400'
                    : isRejected || isSuspended
                      ? 'bg-rose-400'
                      : 'bg-amber-400'
                    }`}
                />
                {statusLabel}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white mt-1">
              {creator?.name}
            </h1>
          </div>

          {isApproved && (
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => setBankModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-800 bg-neutral-900 px-3.5 py-2 text-xs font-medium text-neutral-200 hover:bg-neutral-800 transition cursor-pointer"
              >
                <Building2 className="h-3.5 w-3.5 text-neutral-400" /> Payout Settings
              </button>
              <button
                onClick={() => setPayoutModalOpen(true)}
                disabled={wallet.available < minPayoutAmount}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white text-black px-4 py-2 text-xs font-semibold hover:bg-neutral-200 transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5" /> Request Payout
              </button>
            </div>
          )}
        </div>

        {/* Pre-Approval / Rejected / Suspended Gate */}
        {!isApproved ? (
          <div className="max-w-xl pt-2">
            {isPendingReview && (
              <div className="rounded-xl bg-[#111] p-6 sm:p-7 space-y-6">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-amber-400">
                    Under review · 24–48 hours
                  </p>
                  <h2 className="text-lg font-semibold tracking-tight text-white">
                    Your application is with our team
                  </h2>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    Once approved, your referral link, discount code, and payout settings will appear on this page.
                  </p>
                </div>

                <dl className="divide-y divide-neutral-800/80 border-y border-neutral-800/80 text-xs">
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-neutral-500">Email</dt>
                    <dd className="text-neutral-200 font-medium truncate">{creator?.email}</dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-neutral-500">Platform</dt>
                    <dd className="text-neutral-200 font-medium">
                      {creator?.primaryPlatform || 'Instagram'} ({(creator?.followerCount || 0).toLocaleString()})
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-neutral-500">Handle</dt>
                    <dd className="text-neutral-200 font-medium truncate">
                      {creator?.instagram || creator?.youtube || creator?.otherSocial || '—'}
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    to="/"
                    className="inline-flex items-center justify-center rounded-lg bg-white text-black px-4 py-2 text-xs font-semibold hover:bg-neutral-200 transition"
                  >
                    Back to store
                  </Link>
                  <Link
                    to="/pages/creators"
                    className="inline-flex items-center justify-center rounded-lg border border-neutral-800 px-4 py-2 text-xs font-medium text-neutral-300 hover:text-white hover:border-neutral-700 transition"
                  >
                    Program details
                  </Link>
                </div>
              </div>
            )}

            {isRejected && (
              <div className="rounded-xl bg-[#111] p-6 sm:p-7 space-y-5">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-rose-400">Not approved</p>
                  <h2 className="text-lg font-semibold tracking-tight text-white">
                    Application couldn&apos;t be approved
                  </h2>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    {creator?.rejectionReason ||
                      'Your previous application was not approved. You can update your profile details and apply again.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    to="/pages/creator-application"
                    className="inline-flex items-center justify-center rounded-lg bg-white text-black px-4 py-2 text-xs font-semibold hover:bg-neutral-200 transition"
                  >
                    Update &amp; reapply
                  </Link>
                  <Link
                    to="/contact"
                    className="inline-flex items-center justify-center rounded-lg border border-neutral-800 px-4 py-2 text-xs font-medium text-neutral-300 hover:text-white hover:border-neutral-700 transition"
                  >
                    Contact support
                  </Link>
                </div>
              </div>
            )}

            {isSuspended && (
              <div className="rounded-xl bg-[#111] p-6 sm:p-7 space-y-5">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-rose-400">Account suspended</p>
                  <h2 className="text-lg font-semibold tracking-tight text-white">
                    Creator access is paused
                  </h2>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    {creator?.rejectionReason ||
                      'Your creator account is currently suspended. Contact our team if you need help.'}
                  </p>
                </div>
                <Link
                  to="/contact"
                  className="inline-flex items-center justify-center rounded-lg bg-white text-black px-4 py-2 text-xs font-semibold hover:bg-neutral-200 transition"
                >
                  Contact support
                </Link>
              </div>
            )}
          </div>
        ) : (
          <>

            {/* Tracking Code & Promo Assets Banner */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Primary Tracking Link */}
              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-5 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                    Your Unique Tracking Link (30-Day Attribution)
                  </span>
                  <div className="mt-2 flex items-center justify-between rounded-xl bg-black border border-neutral-800 px-3.5 py-2.5">
                    <span className="text-xs font-mono text-neutral-300 truncate mr-2">
                      {primaryRefLink}
                    </span>
                    <button
                      onClick={() => copyToClipboard(primaryRefLink, 'link')}
                      className="inline-flex items-center gap-1 text-[11px] font-black uppercase text-white bg-neutral-800 hover:bg-neutral-700 px-2.5 py-1.5 rounded-lg transition shrink-0"
                    >
                      {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedLink ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
                <p className="text-[10px] text-neutral-500 mt-3 font-medium">
                  Share in your Instagram Bio, YouTube descriptions, or Story swipe-ups.
                </p>
              </div>

              {/* Exclusive Coupon Code */}
              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                      Audience Discount Code ({creator?.customerDiscountRate || 10}% Off for Buyers)
                    </span>
                    {!couponNeedsRequest && !couponRequestPending && !showUsesRequestForm && (
                      <button
                        type="button"
                        onClick={openUsesRequestForm}
                        className="inline-flex items-center gap-1 rounded-md border border-neutral-700 bg-neutral-800/80 hover:bg-neutral-700 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-300 transition cursor-pointer shrink-0"
                      >
                        <ArrowUpRight className="h-3 w-3" />
                        Request More Uses
                      </button>
                    )}
                  </div>
                  {couponNeedsRequest ? (
                    <div className="mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-3">
                      <p className="text-xs font-bold text-amber-300">
                        Your coupon is {couponStatus.label || couponStatus.state}.
                      </p>
                      {couponRequestPending ? (
                        <p className="text-[11px] text-neutral-300 mt-1">
                          Request pending{couponStatus.requestedUses ? ` (${couponStatus.requestedUses} uses requested)` : ''}. When admin approves it, you get a new coupon code and more uses.
                        </p>
                      ) : (
                        <form onSubmit={handleRequestCoupon} className="mt-2 space-y-2.5">
                          <p className="text-[11px] text-neutral-400">
                            Ask admin for a new coupon and specify how many uses you need.
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="number"
                              min="1"
                              value={requestedUsesInput}
                              onChange={(e) => setRequestedUsesInput(e.target.value)}
                              placeholder={`Uses (e.g. ${creator?.couponUsageLimit || 10})`}
                              className="w-36 rounded-lg border border-neutral-700 bg-black px-2.5 py-1.5 text-xs text-white placeholder:text-neutral-500 focus:border-amber-400 focus:outline-none"
                            />
                            <button
                              type="submit"
                              disabled={couponRequesting}
                              className="inline-flex items-center rounded-lg bg-white text-black px-3 py-1.5 text-[11px] font-black uppercase tracking-wider disabled:opacity-50 cursor-pointer"
                            >
                              {couponRequesting ? 'Requesting...' : 'Request coupon'}
                            </button>
                          </div>
                        </form>
                      )}
                      {couponRequestError && (
                        <p className="text-[11px] text-rose-400 mt-2">{couponRequestError}</p>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="mt-2 flex items-center justify-between rounded-xl bg-black border border-neutral-800 px-3.5 py-2.5">
                        <span className="text-xs font-mono font-black text-amber-400 tracking-wider">
                          {creator?.couponCode || 'GENERATING'}
                        </span>
                        <button
                          onClick={() => copyToClipboard(creator?.couponCode, 'code')}
                          className="inline-flex items-center gap-1 text-[11px] font-black uppercase text-white bg-neutral-800 hover:bg-neutral-700 px-2.5 py-1.5 rounded-lg transition shrink-0 cursor-pointer"
                        >
                          {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                          {copiedCode ? 'Copied' : 'Copy Code'}
                        </button>
                      </div>

                      {couponRequestPending && (
                        <div className="mt-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200 flex items-center gap-2">
                          <Clock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                          <span>
                            Increase request pending
                            {couponStatus.requestedExtraUses
                              ? ` (+${couponStatus.requestedExtraUses} extra uses → ${couponStatus.requestedUses} total)`
                              : couponStatus.requestedUses
                              ? ` (${couponStatus.requestedUses} total uses requested)`
                              : ''} — awaiting admin approval.
                          </span>
                        </div>
                      )}

                      {!couponRequestPending && showUsesRequestForm && (
                        <form onSubmit={handleRequestCoupon} className="mt-2.5 rounded-xl border border-neutral-700 bg-black/80 p-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-white">Request Extra Coupon Uses</span>
                            <span className="text-[10px] text-neutral-400">
                              Current: {couponStatus.usageLimit || creator?.couponUsageLimit || 10} uses
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="number"
                              required
                              min="1"
                              max="100000"
                              value={requestedUsesInput}
                              onChange={(e) => setRequestedUsesInput(e.target.value)}
                              placeholder="Extra uses to add (e.g. 5)"
                              className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-xs text-white placeholder:text-neutral-500 focus:border-amber-400 focus:outline-none"
                            />
                            <input
                              type="text"
                              value={requestedUsesReason}
                              onChange={(e) => setRequestedUsesReason(e.target.value)}
                              placeholder="Note for admin (optional)"
                              maxLength={240}
                              className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-xs text-white placeholder:text-neutral-500 focus:border-amber-400 focus:outline-none"
                            />
                          </div>
                          {Number(requestedUsesInput) >= 1 && (
                            <p className="text-[10.5px] text-amber-300 font-medium">
                              +{Math.floor(Number(requestedUsesInput))} extra uses &rarr; New total will be{' '}
                              <strong>
                                {(couponStatus.usageLimit || creator?.couponUsageLimit || 10) + Math.floor(Number(requestedUsesInput))} uses
                              </strong>
                            </p>
                          )}
                          {couponRequestError && (
                            <p className="text-[11px] text-rose-400">{couponRequestError}</p>
                          )}
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setShowUsesRequestForm(false);
                                setCouponRequestError('');
                              }}
                              className="rounded-lg border border-neutral-700 px-3 py-1.5 text-[11px] font-bold text-neutral-300 hover:text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={couponRequesting}
                              className="rounded-lg bg-amber-400 hover:bg-amber-300 text-black px-3 py-1.5 text-[11px] font-black uppercase tracking-wider disabled:opacity-50 cursor-pointer"
                            >
                              {couponRequesting ? 'Sending...' : 'Send Request'}
                            </button>
                          </div>
                        </form>
                      )}

                      {couponRequestSuccess && !couponRequestPending && (
                        <p className="text-[11px] text-emerald-400 mt-2">{couponRequestSuccess}</p>
                      )}
                    </>
                  )}
                </div>
                <p className="text-[10px] text-neutral-500 mt-3 font-medium">
                  {couponStatus.usageLimit > 0
                    ? `${couponStatus.remaining ?? 0} of ${couponStatus.usageLimit} uses left. `
                    : ''}
                  Customers receive a discount at checkout. You earn {creator?.commissionRate ?? 10}% after the order is delivered and the return window ends.
                </p>
              </div>
            </div>

            {/* Performance Metric Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/40 p-5">
                <span className="text-[10px] font-black uppercase tracking-widest text-neutral-500 block">Total Coupon Applied</span>
                <p className="text-2xl font-black text-white mt-1">{(stats.couponsApplied || 0).toLocaleString('en-IN')}</p>
              </div>
              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/40 p-5">
                <span className="text-[10px] font-black uppercase tracking-widest text-neutral-500 block">Attributed Orders</span>
                <p className="text-2xl font-black text-white mt-1">{stats.orders?.toLocaleString()}</p>
              </div>
              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/40 p-5">
                <span className="text-[10px] font-black uppercase tracking-widest text-neutral-500 block">Total Sales</span>
                <p className="text-2xl font-black text-white mt-1">₹{stats.sales?.toLocaleString('en-IN')}</p>
              </div>
              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/40 p-5">
                <span className="text-[10px] font-black uppercase tracking-widest text-neutral-500 block">Referral Link Conversion</span>
                <p className="text-2xl font-black text-white mt-1">{stats.conversionRate || '—'}</p>
                <p className="text-[10px] text-neutral-500 mt-2">
                  {stats.clicks > 0
                    ? `${stats.linkOrders || 0} link orders from ${stats.clicks} tracked clicks. Coupon orders are counted separately.`
                    : 'No tracked link clicks yet. Coupon orders are counted separately.'}
                </p>
              </div>
            </div>

            {/* Wallet & Commission Ledger Breakdown */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-amber-500/40 bg-neutral-900/90 p-5 shadow-inner">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">Available Wallet</span>
                  <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">Ready</span>
                </div>
                <p className="text-2xl font-black text-amber-400 mt-1">₹{(wallet.available || 0).toLocaleString('en-IN')}</p>
                <p className="text-[11px] text-neutral-400 mt-2">Minimum payout ₹{minPayoutAmount.toLocaleString('en-IN')}</p>
                <p className="text-[10px] text-neutral-500 mt-1">Earned after delivery and the return window. Minimum payout is ₹{minPayoutAmount.toLocaleString('en-IN')}.</p>
                {(wallet.available || 0) < 0 && (
                  <p className="text-[10px] text-rose-400 mt-1">An order you were already paid for was returned. This amount comes off your next earnings.</p>
                )}
              </div>

              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/40 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-widest text-neutral-400">Not earned yet</span>
                  <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-neutral-800 text-neutral-300">Held</span>
                </div>
                <p className="text-2xl font-black text-neutral-200 mt-1">₹{(wallet.pending || 0).toLocaleString('en-IN')}</p>
                <p className="text-[10px] text-neutral-500 mt-1">Held until delivery and the return window ends. Then it moves to Available Wallet.</p>
                <p className="text-[10px] text-neutral-500 mt-1">When available balance reaches ₹{minPayoutAmount.toLocaleString('en-IN')}, add bank/UPI details in Payout Settings and request payment. The request is sent to the admin for processing.</p>
              </div>

              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/40 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">Total Paid Out</span>
                  <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400">Completed</span>
                </div>
                <p className="text-2xl font-black text-emerald-400 mt-1">₹{(wallet.paid || 0).toLocaleString('en-IN')}</p>
                <p className="text-[10px] text-neutral-500 mt-1">Successfully transferred to bank/UPI</p>
              </div>

              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/40 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-widest text-neutral-500">Reversed</span>
                  <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-neutral-800 text-neutral-400">Adjusted</span>
                </div>
                <p className="text-2xl font-black text-neutral-400 mt-1">₹{(wallet.reversed || 0).toLocaleString('en-IN')}</p>
                <p className="text-[10px] text-neutral-500 mt-1">From cancelled orders or refunds</p>
              </div>
            </div>

            {/* Products this creator can sell, with per-product results */}
            <div className="rounded-2xl border border-neutral-800 bg-neutral-900/40 p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider text-white">
                    {hasAssignedProducts ? 'Your assigned products' : 'Products you can sell'}
                  </h3>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    {hasAssignedProducts
                      ? 'These are the products admin assigned to you. Orders, units, sales, and commission are recorded for each one.'
                      : 'No products are assigned yet, so you can promote the catalog. Sales are still recorded per product.'}
                  </p>
                </div>
              </div>

              {sellableProducts.length === 0 ? (
                <p className="text-xs text-neutral-500 py-6 text-center">No products available yet.</p>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-neutral-300 min-w-[640px]">
                      <thead className="text-[10px] uppercase tracking-wider text-neutral-500 border-b border-neutral-800">
                        <tr>
                          <th className="py-2 pr-3 font-bold">Product</th>
                          <th className="py-2 px-3 font-bold">Orders</th>
                          <th className="py-2 px-3 font-bold">Units</th>
                          <th className="py-2 px-3 font-bold">Sales</th>
                          <th className="py-2 px-3 font-bold">Commission</th>
                          <th className="py-2 pl-3 font-bold text-right">Link</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-800">
                        {visibleProducts.map((p) => {
                          const productLink = `${storeOrigin}/products/${p.slug}?ref=${creator?.creatorCode}`;
                          return (
                            <tr key={p._id}>
                              <td className="py-2.5 pr-3">
                                <div className="flex items-center gap-2.5">
                                  <img
                                    src={getMediaUrl(p.images?.[0])}
                                    alt=""
                                    className="h-10 w-10 rounded-lg object-cover bg-neutral-900"
                                  />
                                  <div className="min-w-0">
                                    <p className="font-bold text-white truncate max-w-[220px]">{p.name}</p>
                                    <p className="text-[10px] text-neutral-500">₹{p.price}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 font-bold text-white">{p.orders || 0}</td>
                              <td className="py-2.5 px-3">{p.units || 0}</td>
                              <td className="py-2.5 px-3">₹{(p.sales || 0).toLocaleString('en-IN')}</td>
                              <td className="py-2.5 px-3 text-emerald-400 font-bold">₹{(p.commission || 0).toLocaleString('en-IN')}</td>
                              <td className="py-2.5 pl-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => copyToClipboard(productLink, 'code')}
                                  className="inline-flex items-center gap-1 rounded-md border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-neutral-200 hover:text-white"
                                >
                                  <Copy className="h-3 w-3" />
                                  Copy
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {sellableProducts.length > INITIAL_VISIBLE_PRODUCTS && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-800/80">
                      <span className="text-[11px] text-neutral-400">
                        Showing {visibleProducts.length} of {sellableProducts.length} products
                      </span>
                      <div className="flex items-center gap-2">
                        {visibleProductCount > INITIAL_VISIBLE_PRODUCTS && (
                          <button
                            type="button"
                            onClick={() => setVisibleProductCount(INITIAL_VISIBLE_PRODUCTS)}
                            className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-300 hover:text-white hover:border-neutral-500 transition cursor-pointer"
                          >
                            <ChevronUp className="h-3.5 w-3.5" />
                            Show Less
                          </button>
                        )}
                        {remainingProducts > 0 && (
                          <button
                            type="button"
                            onClick={() => setVisibleProductCount((prev) => prev + VISIBLE_PRODUCTS_STEP)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-white text-black px-3.5 py-1.5 text-[11px] font-black uppercase tracking-wider hover:bg-neutral-200 transition cursor-pointer"
                          >
                            <ChevronDown className="h-3.5 w-3.5" />
                            Show More ({Math.min(VISIBLE_PRODUCTS_STEP, remainingProducts)} more)
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Two-Column: Attributed Orders & Payout History */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Attributed Orders */}
              <div className="lg:col-span-7 rounded-2xl border border-neutral-800 bg-neutral-900/40 p-6 space-y-4">
                <h3 className="text-sm font-black uppercase tracking-wider text-white">
                  Recent Attributed Commissions
                </h3>
                {transactions.length === 0 ? (
                  <p className="text-xs text-neutral-500 py-6 text-center">No orders recorded yet. Share your link to start earning!</p>
                ) : (
                  <div className="space-y-2.5">
                    {transactions.map((tx) => (
                      <div key={tx._id} className="flex items-center justify-between rounded-xl border border-neutral-800 bg-black/50 p-3.5">
                        <div>
                          <p className="text-xs font-bold text-white">Order #{tx.orderNumber || 'AMY'}</p>
                          <p className="text-[10px] text-neutral-400 mt-0.5">
                            Sale: ₹{tx.eligibleOrderValue} &bull; Rate: {tx.commissionRate}%
                          </p>
                        </div>
                        <div className="text-right">
                          <span className={`text-xs font-black block ${tx.status === 'available' ? 'text-emerald-400' : 'text-neutral-300'}`}>
                            +₹{tx.commissionAmount}
                          </span>
                          <span className="text-[9px] font-bold uppercase text-neutral-500">
                            {tx.status === 'available'
                              ? 'Earned'
                              : tx.availableAt
                                ? `Not earned · ${new Date(tx.availableAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
                                : 'Not earned · awaiting delivery'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Payout History */}
              <div className="lg:col-span-5 rounded-2xl border border-neutral-800 bg-neutral-900/40 p-6 space-y-4">
                <h3 className="text-sm font-black uppercase tracking-wider text-white">
                  Payout Requests
                </h3>
                {payouts.length === 0 ? (
                  <p className="text-xs text-neutral-500 py-6 text-center">No payout requests submitted yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {payouts.map((py) => (
                      <div key={py._id} className="flex items-center justify-between rounded-xl border border-neutral-800 bg-black/50 p-3.5">
                        <div>
                          <p className="text-xs font-bold text-white">₹{py.amount?.toLocaleString('en-IN')}</p>
                          <p className="text-[10px] text-neutral-400 mt-0.5">
                            {new Date(py.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${py.status === 'paid' ? 'bg-emerald-500/20 text-emerald-400' :
                            py.status === 'requested' ? 'bg-amber-500/20 text-amber-400' :
                              'bg-neutral-800 text-neutral-400'
                            }`}>
                            {py.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}

      </div>

      {/* Payout Request Modal */}
      {payoutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="max-w-md w-full rounded-3xl border border-neutral-800 bg-neutral-900 p-6 space-y-4">
            <h3 className="text-base font-black uppercase tracking-wide text-white">Request Payout</h3>
            <p className="text-xs text-neutral-400">
              Available for withdrawal: <strong className="text-white font-black">₹{wallet.available}</strong> (Minimum payout ₹{minPayoutAmount.toLocaleString('en-IN')})
            </p>

            {payoutMsg && (
              <p className="text-xs text-rose-400 bg-rose-500/10 p-3 rounded-xl border border-rose-500/20">{payoutMsg}</p>
            )}

            <form onSubmit={handleRequestPayout} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-neutral-300 mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  min={minPayoutAmount}
                  max={wallet.available}
                  required
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  placeholder="e.g. 1500"
                  className="w-full rounded-xl border border-neutral-800 bg-black p-3 text-xs font-semibold text-white focus:outline-none focus:border-white"
                />
              </div>

              <div className="flex gap-2 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setPayoutModalOpen(false)}
                  className="rounded-xl border border-neutral-800 px-4 py-2 text-xs font-bold text-neutral-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={payoutSubmitting}
                  className="rounded-xl bg-white text-black px-5 py-2 text-xs font-black uppercase tracking-wider hover:bg-neutral-200 transition"
                >
                  {payoutSubmitting ? 'Requesting...' : 'Confirm Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bank Details Modal */}
      {bankModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="max-w-md w-full rounded-3xl border border-neutral-800 bg-neutral-900 p-6 space-y-4">
            <h3 className="text-base font-black uppercase tracking-wide text-white">Bank &amp; UPI Details</h3>
            <p className="text-xs text-neutral-400">
              Your payout details are used only to send your creator payouts.
            </p>

            <form onSubmit={handleSaveBank} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-neutral-300 mb-1">UPI ID (Fastest)</label>
                <input
                  type="text"
                  value={bankForm.upiId || ''}
                  onChange={(e) => setBankForm({ ...bankForm, upiId: e.target.value })}
                  placeholder="yourname@okhdfcbank"
                  className="w-full rounded-xl border border-neutral-800 bg-black p-3 text-xs font-semibold text-white focus:outline-none focus:border-white"
                />
              </div>

              <div className="text-center text-[10px] uppercase font-bold text-neutral-500 py-1">— OR BANK ACCOUNT —</div>

              <div>
                <label className="block text-xs font-bold text-neutral-300 mb-1">Account Holder Name</label>
                <input
                  type="text"
                  value={bankForm.accountHolderName || ''}
                  onChange={(e) => setBankForm({ ...bankForm, accountHolderName: e.target.value })}
                  placeholder="Account name"
                  className="w-full rounded-xl border border-neutral-800 bg-black p-3 text-xs font-semibold text-white focus:outline-none focus:border-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-300 mb-1">Account Number</label>
                <input
                  type="text"
                  value={bankForm.accountNumber || ''}
                  onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
                  placeholder="Bank account number"
                  className="w-full rounded-xl border border-neutral-800 bg-black p-3 text-xs font-semibold text-white focus:outline-none focus:border-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-neutral-300 mb-1">IFSC Code</label>
                  <input
                    type="text"
                    value={bankForm.ifscCode || ''}
                    onChange={(e) => setBankForm({ ...bankForm, ifscCode: e.target.value.toUpperCase() })}
                    placeholder="HDFC000..."
                    className="w-full rounded-xl border border-neutral-800 bg-black p-3 text-xs font-semibold text-white uppercase focus:outline-none focus:border-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-300 mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={bankForm.bankName || ''}
                    onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                    placeholder="HDFC Bank"
                    className="w-full rounded-xl border border-neutral-800 bg-black p-3 text-xs font-semibold text-white focus:outline-none focus:border-white"
                  />
                </div>
              </div>

              <div className="flex gap-2 justify-end pt-3">
                <button
                  type="button"
                  onClick={() => setBankModalOpen(false)}
                  className="rounded-xl border border-neutral-800 px-4 py-2 text-xs font-bold text-neutral-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-white text-black px-5 py-2 text-xs font-black uppercase tracking-wider hover:bg-neutral-200 transition"
                >
                  Save Details
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
