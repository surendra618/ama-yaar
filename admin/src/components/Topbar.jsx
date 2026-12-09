import { useRef, useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  Menu,
  Bell,
  ChevronDown,
  LogOut,
  Search,
  Store,
  Sparkles,
  User,
  ShieldCheck,
  ExternalLink,
  CheckCircle2,
  Package,
  RotateCcw,
  Users,
  Wallet,
  Percent,
  X,
} from 'lucide-react';
import { logout } from '../features/auth/authSlice';
import AdminLogo from './AdminLogo';
import socket, { joinAdminRoom } from '../lib/socket';
import api from '../lib/axios';
import { STORE_URL } from '../utils/storeUrl';
import {
  denyAudioPermission,
  getAudioPermission,
  grantAudioPermission,
  playNotificationSound,
  startOrderAlarm,
  stopOrderAlarm,
} from '../utils/notificationSound';

export default function Topbar({ onMenuClick }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);

  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [notificationsList, setNotificationsList] = useState([]);
  const [liveAlert, setLiveAlert] = useState(null);
  const [audioPromptOpen, setAudioPromptOpen] = useState(() => !getAudioPermission());
  const [soundAllowed, setSoundAllowed] = useState(() => getAudioPermission() === 'granted');

  const menuRef = useRef(null);
  const notifRef = useRef(null);
  const orderAlarmRef = useRef(false);

  // Load real notifications from backend on mount
  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        const res = await api.get('/notifications', { skipErrorToast: true });
        const list = res.data?.data?.notifications || [];
        if (list.length > 0) {
          setNotificationsList(
            list.map((n) => ({
              id: n._id,
              title: n.title,
              message: n.message,
              time: formatRelativeTime(n.createdAt),
              icon: n.type === 'newOrder' || n.type === 'order' ? Package : Sparkles,
              unread: !n.isRead,
            }))
          );
        }
      } catch (err) {
        console.warn('Failed to fetch admin notifications:', err.message);
      }
    };

    fetchNotifications();
  }, []);

  const allowNotificationSound = async () => {
    await grantAudioPermission();
    setSoundAllowed(true);
    setAudioPromptOpen(false);
    if (orderAlarmRef.current) startOrderAlarm();
  };

  const blockNotificationSound = () => {
    denyAudioPermission();
    setSoundAllowed(false);
    setAudioPromptOpen(false);
  };

  const formatRelativeTime = (dateStr) => {
    if (!dateStr) return 'Just now';
    const diff = Math.floor((new Date() - new Date(dateStr)) / 1000);
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  useEffect(() => {
    joinAdminRoom();

    const showAlert = (alert) => {
      if (alert.kind === 'order' || alert.kind === 'return') {
        orderAlarmRef.current = true;
        if (getAudioPermission() === 'granted') startOrderAlarm();
        else setAudioPromptOpen(true);
      } else {
        playNotificationSound();
      }
      setLiveAlert(alert);
    };

    const handleNewOrder = (data) => {
      const alert = {
        id: `order-${data.orderId || Date.now()}`,
        kind: 'order',
        title: `New order #${data.orderNumber || ''}`,
        message: `${data.customerName || 'Customer'} placed an order for ₹${data.total ?? 0}`,
        to: '/orders',
      };
      showAlert(alert);
      setNotificationsList((prev) => [
        {
          id: alert.id,
          title: `New Order: #${data.orderNumber} (₹${data.total})`,
          message: `${data.customerName || 'Customer'} placed an order`,
          time: 'Just now',
          icon: Package,
          unread: true,
        },
        ...prev.slice(0, 19),
      ]);
    };

    const handleNewCreator = (data) => {
      const handle = data.handle ? ` @${data.handle}` : '';
      const alert = {
        id: `creator-${data.creatorId || Date.now()}`,
        kind: 'creator',
        title: 'New creator application',
        message: `${data.name || 'A creator'}${handle} just applied`,
        to: '/creators',
      };
      showAlert(alert);
      setNotificationsList((prev) => [
        {
          id: alert.id,
          title: `New creator: ${data.name || 'Application'}`,
          message: alert.message,
          time: 'Just now',
          icon: Users,
          unread: true,
        },
        ...prev.slice(0, 19),
      ]);
    };

    const handleNewPayout = (data) => {
      const count = Number(data.pendingCount) || 1;
      const alert = {
        id: `payout-${data.payoutId || Date.now()}`,
        kind: 'payout',
        title: `Payout request ₹${data.amount ?? 0}`,
        message: `${data.name || 'A creator'} requested a payout. ${count} request${count === 1 ? '' : 's'} waiting.`,
        to: '/creators',
        tab: 'payouts',
        count,
      };
      showAlert(alert);
      setNotificationsList((prev) => [
        {
          id: alert.id,
          title: `Payout request: ₹${data.amount} (${data.name || 'Creator'})`,
          message: alert.message,
          time: 'Just now',
          icon: Wallet,
          unread: true,
          to: '/creators',
          tab: 'payouts',
        },
        ...prev.slice(0, 19),
      ]);
    };

    const handleCouponRequest = (data) => {
      const count = Number(data.pendingCount) || 1;
      const alert = {
        id: `coupon-req-${data.creatorId || Date.now()}`,
        kind: 'coupon',
        title: data.requestedUses
          ? `Coupon request (${data.requestedUses} uses)`
          : 'Creator coupon request',
        message: `${data.name || 'A creator'} (${data.couponCode || 'Code'}) requested ${data.requestedUses ? `${data.requestedUses} uses` : 'a coupon'}. ${count} request${count === 1 ? '' : 's'} waiting.`,
        to: '/creators',
        tab: 'coupon_requested',
        count,
      };
      showAlert(alert);
      setNotificationsList((prev) => [
        {
          id: alert.id,
          title: `Coupon request: ${data.name || 'Creator'}${data.requestedUses ? ` (${data.requestedUses} uses)` : ''}`,
          message: alert.message,
          time: 'Just now',
          icon: Percent,
          unread: true,
          to: '/creators',
          tab: 'coupon_requested',
        },
        ...prev.slice(0, 19),
      ]);
    };

    const handleReturn = (data) => {
      const label = String(data.status || 'requested').replace(/_/g, ' ');
      const alert = {
        id: `return-${data.returnId || Date.now()}`,
        kind: 'return',
        title: data.productName ? `${data.productName}` : 'Product return',
        message: `${data.customerName || 'A customer'} · order #${data.orderNumber || ''} is ${label}`,
        to: data.orderId ? `/orders/${data.orderId}` : '/returns',
      };
      showAlert(alert);
      setNotificationsList((prev) => [
        {
          id: alert.id,
          title: `Return ${label}: #${data.orderNumber || ''}`,
          message: alert.message,
          time: 'Just now',
          icon: RotateCcw,
          unread: true,
          to: alert.to,
        },
        ...prev.slice(0, 19),
      ]);
    };

    const handleAdminNotif = (data) => {
      if (data?.event === 'couponRequest') return;
      const title = data.title || 'New Admin Alert';
      const isReturn = /return/i.test(title);
      const isPayout = /payout/i.test(title);
      const isCreator = /creator/i.test(title);
      const isOrder = /order/i.test(title);
      if (!isCreator && !isOrder && !isPayout && !isReturn) playNotificationSound();
      setNotificationsList((prev) => [
        {
          id: Date.now(),
          title,
          message: data.message || '',
          time: 'Just now',
          icon: isReturn ? RotateCcw : isPayout ? Wallet : isCreator ? Users : isOrder ? Package : Sparkles,
          unread: true,
          to: isReturn ? '/returns' : isPayout || isCreator ? '/creators' : isOrder ? '/orders' : '/activity',
          tab: isPayout ? 'payouts' : undefined,
        },
        ...prev.slice(0, 19),
      ]);
    };

    socket.on('order_placed', handleNewOrder);
    socket.on('creator_applied', handleNewCreator);
    socket.on('payout_requested', handleNewPayout);
    socket.on('coupon_requested', handleCouponRequest);
    socket.on('return_requested', handleReturn);
    socket.on('new_admin_notification', handleAdminNotif);

    return () => {
      socket.off('order_placed', handleNewOrder);
      socket.off('creator_applied', handleNewCreator);
      socket.off('payout_requested', handleNewPayout);
      socket.off('coupon_requested', handleCouponRequest);
      socket.off('return_requested', handleReturn);
      socket.off('new_admin_notification', handleAdminNotif);
    };
  }, []);

  useEffect(() => {
    if (!liveAlert || liveAlert.kind === 'order' || liveAlert.kind === 'return' || liveAlert.kind === 'payout' || liveAlert.kind === 'coupon') return undefined;
    const timer = setTimeout(() => setLiveAlert(null), 8000);
    return () => clearTimeout(timer);
  }, [liveAlert]);

  useEffect(() => () => stopOrderAlarm(), []);

  const dismissLiveAlert = ({ stopRing = false } = {}) => {
    if (stopRing || liveAlert?.kind === 'order' || liveAlert?.kind === 'return') {
      orderAlarmRef.current = false;
      stopOrderAlarm();
    }
    setLiveAlert(null);
  };

  const openAlert = (alert) => {
    if (alert?.tab === 'payouts') {
      sessionStorage.setItem('ama-admin:creators.tab', JSON.stringify('payouts'));
      window.dispatchEvent(new Event('ama-open-payouts'));
    } else if (alert?.tab === 'coupon_requested') {
      sessionStorage.setItem('ama-admin:creators.tab', JSON.stringify('coupon_requests'));
      window.dispatchEvent(new Event('ama-open-coupon-requests'));
    }
    dismissLiveAlert({ stopRing: true });
    if (alert?.to) navigate(alert.to);
  };

  const unreadCount = notificationsList.filter((n) => n.unread).length;

  useEffect(() => {
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleLogout = () => {
    dispatch(logout());
    navigate('/login');
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/products?search=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const SAMPLE_NOTIFICATIONS = [
    { id: 1, title: 'New order #1049 received', time: '5m ago', icon: Package, unread: true },
    { id: 2, title: 'Product stock low: Oversized Tee', time: '1h ago', icon: Sparkles, unread: true },
    { id: 3, title: 'Payment verified for #1045', time: '3h ago', icon: CheckCircle2, unread: false },
  ];

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
      {/* Left side: Hamburger button + Logo (Mobile) + Search Bar */}
      <div className="flex items-center gap-4">
        {/* Toggle button for Sidebar (mobile) */}
        <button
          onClick={onMenuClick}
          className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 transition md:hidden"
          aria-label="Toggle navigation"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Mobile Logo View */}
        <div className="md:hidden">
          <AdminLogo size="sm" />
        </div>

        {/* Search Bar */}
        <form onSubmit={handleSearchSubmit} className="relative hidden sm:block">
          <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search products, orders, users..."
            className="w-64 lg:w-80 rounded-md border border-slate-200 bg-slate-50/80 py-2 pl-10 pr-12 text-xs font-medium text-slate-900 placeholder-slate-400 transition-all focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          <div className="pointer-events-none absolute right-2.5 top-2 flex items-center gap-0.5 rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
            <span>⌘K</span>
          </div>
        </form>
      </div>

      {/* Right side: Store View Button + Notifications + User Menu */}
      <div className="flex items-center gap-3">

        {/* View Customer Store button */}
        <a
          href={STORE_URL}
          target="_blank"
          rel="noreferrer"
          className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50/60 px-3 py-1.5 text-xs font-bold text-indigo-600 hover:bg-indigo-100/80 transition"
          title="Open Customer Front Store"
        >
          <Store className="h-3.5 w-3.5" />
          <span>Live Store</span>
          <ExternalLink className="h-3 w-3 opacity-60" />
        </a>

        {/* Notifications Dropdown */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setNotifOpen((v) => !v)}
            className={`relative rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 ${notifOpen ? 'bg-slate-100 text-indigo-600' : ''
              }`}
            title="Notifications"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-black text-white shadow-xs ring-2 ring-white">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 z-50 mt-2 w-72 rounded-md bg-white p-3 shadow-lg ring-1 ring-slate-200">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 px-1">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold text-slate-900">Notifications</h4>
                  {unreadCount > 0 && (
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-extrabold text-indigo-600">
                      {unreadCount} New
                    </span>
                  )}
                </div>
                {!soundAllowed && (
                  <button
                    type="button"
                    onClick={allowNotificationSound}
                    className="mr-2 text-[11px] font-semibold text-slate-500 hover:text-indigo-600 hover:underline cursor-pointer"
                  >
                    Enable sound
                  </button>
                )}
                <button
                  onClick={async () => {
                    try {
                      await api.patch('/notifications/all/read');
                    } catch (_) {}
                    setNotificationsList((prev) => prev.map((n) => ({ ...n, unread: false })));
                  }}
                  className="text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer"
                >
                  Mark read
                </button>
              </div>

              <div className="mt-2 space-y-1">
                {notificationsList.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400 font-medium">
                    No new notifications
                  </p>
                ) : (
                  notificationsList.slice(0, 5).map((n) => {
                    const IconComp = n.icon;
                    return (
                      <div
                        key={n.id}
                        onClick={() => {
                          setNotifOpen(false);
                          if (n.tab === 'payouts' || (n.title || '').toLowerCase().includes('payout')) {
                            sessionStorage.setItem('ama-admin:creators.tab', JSON.stringify('payouts'));
                            window.dispatchEvent(new Event('ama-open-payouts'));
                            navigate('/creators');
                            return;
                          }
                          if (n.tab === 'coupon_requested' || (n.title || '').toLowerCase().includes('coupon request')) {
                            sessionStorage.setItem('ama-admin:creators.tab', JSON.stringify('coupon_requests'));
                            window.dispatchEvent(new Event('ama-open-coupon-requests'));
                            navigate('/creators');
                            return;
                          }
                          if (n.to) {
                            navigate(n.to);
                            return;
                          }
                          const t = (n.title || '').toLowerCase();
                          if (t.includes('creator')) {
                            navigate('/creators');
                          } else if (t.includes('order')) {
                            navigate('/orders');
                          } else if (t.includes('user') || t.includes('customer') || t.includes('login')) {
                            navigate('/customers');
                          } else {
                            navigate('/activity');
                          }
                        }}
                        className={`flex items-start gap-3 rounded-lg p-2 transition hover:bg-slate-50 cursor-pointer ${
                          n.unread ? 'bg-indigo-50/40' : ''
                        }`}
                      >
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
                          <IconComp className="h-3.5 w-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-800">{n.title}</p>
                          <p className="text-[10px] font-medium text-slate-400">{n.time}</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="mt-2 border-t border-slate-100 pt-2 text-center">
                <Link
                  to="/activity"
                  onClick={() => setNotifOpen(false)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800 hover:underline"
                >
                  <span>View all activity</span>
                  {notificationsList.length > 5 && (
                    <span className="rounded bg-indigo-50 text-indigo-700 px-1.5 py-0.2 text-[10px] font-mono font-bold">
                      {notificationsList.length}
                    </span>
                  )}
                  <span>&rarr;</span>
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* User Profile Menu */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-2 rounded-md border border-slate-200/60 bg-slate-50 py-1 pl-1.5 pr-2.5 text-slate-700 hover:bg-slate-100 transition shadow-xs"
          >
            {/* Avatar Circle with Badge */}
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-xs font-black text-white">
              {user?.name?.charAt(0).toUpperCase() || 'A'}
            </div>

            <div className="hidden flex-col items-start leading-none sm:flex">
              <span className="text-xs font-bold text-slate-900">Admin</span>
              <span className="text-[9px] font-bold text-indigo-600">Super Admin</span>
            </div>

            <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
          </button>

          {menuOpen && (
            <div className="absolute right-0 z-50 mt-2 w-48 rounded-md bg-white p-2 shadow-xl ring-1 ring-slate-900/10 animate-in fade-in zoom-in-95 duration-150">
              <div className="border-b border-slate-100 p-3 bg-slate-50/60 rounded-md mb-1">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-indigo-600" />
                  <p className="truncate text-xs font-bold text-slate-900">Admin</p>
                </div>
                <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500">{user?.email || 'admin@amayaar.in'}</p>
              </div>

              <div className="space-y-0.5">
                <a
                  href={STORE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  <Store className="h-4 w-4 text-slate-400" /> View Store Front
                </a>
                <button
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                >
                  <LogOut className="h-4 w-4" /> Sign Out
                </button>
              </div>
            </div>
          )}
        </div>

      </div>

      {liveAlert && (
        <div className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/25 p-6">
        <div
          className="pointer-events-auto w-[min(100%,40rem)] rounded-2xl border border-slate-200 bg-white p-7 shadow-2xl sm:p-8"
          style={{ animation: 'ay-popup-in 280ms cubic-bezier(0.16, 1, 0.3, 1) both' }}
        >
          <style>{`@keyframes ay-popup-in { 0% { opacity: 0; transform: translateY(10px) scale(0.94); } 100% { opacity: 1; transform: translateY(0) scale(1); } }`}</style>
          <div className="flex items-start gap-5">
            <div className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full ${
              liveAlert.kind === 'order'
                ? 'bg-emerald-50 text-emerald-600'
                : liveAlert.kind === 'return'
                  ? 'bg-orange-50 text-orange-600'
                : liveAlert.kind === 'payout'
                  ? 'bg-indigo-50 text-indigo-600'
                : liveAlert.kind === 'coupon'
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-amber-50 text-amber-600'
            }`}>
              {liveAlert.kind === 'order' ? <Package className="h-8 w-8" /> : liveAlert.kind === 'return' ? <RotateCcw className="h-8 w-8" /> : liveAlert.kind === 'payout' ? <Wallet className="h-8 w-8" /> : liveAlert.kind === 'coupon' ? <Percent className="h-8 w-8" /> : <Users className="h-8 w-8" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black uppercase tracking-wider text-slate-400">
                {liveAlert.kind === 'order' ? 'New order' : liveAlert.kind === 'return' ? 'Product return' : liveAlert.kind === 'payout' ? 'Payout request' : liveAlert.kind === 'coupon' ? 'Coupon request' : 'New creator'}
              </p>
              <p className="mt-1.5 text-2xl font-bold leading-tight text-slate-900">{liveAlert.title}</p>
              <p className="mt-2 text-base text-slate-500">{liveAlert.message}</p>
              {(liveAlert.kind === 'payout' || liveAlert.kind === 'coupon') && (
                <p className={`mt-3 inline-flex rounded-full px-3 py-1 text-sm font-black ${
                  liveAlert.kind === 'payout' ? 'bg-indigo-50 text-indigo-700' : 'bg-amber-50 text-amber-700'
                }`}>
                  {liveAlert.count} waiting
                </p>
              )}
              <div className="mt-6 flex items-center gap-3">
                {(liveAlert.kind === 'order' || liveAlert.kind === 'return') && (
                  <button
                    type="button"
                    onClick={() => dismissLiveAlert({ stopRing: true })}
                    className="rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-700"
                  >
                    Stop ring
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openAlert(liveAlert)}
                  className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
                >
                  Open
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismissLiveAlert({ stopRing: true })}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Dismiss alert"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        </div>
      )}

      {audioPromptOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/40 p-4">
          <div
            className="w-full max-w-sm rounded-xl bg-white p-5 shadow-2xl ring-1 ring-slate-200"
            style={{ animation: 'ay-popup-in 280ms cubic-bezier(0.16, 1, 0.3, 1) both' }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="audio-permission-title"
          >
            <style>{`@keyframes ay-popup-in { 0% { opacity: 0; transform: translateY(10px) scale(0.94); } 100% { opacity: 1; transform: translateY(0) scale(1); } }`}</style>
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <Bell className="h-5 w-5" />
            </div>
            <h2 id="audio-permission-title" className="mt-3 text-base font-bold text-slate-900">
              Allow notification sounds?
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              AMA YAAR Admin wants to play a sound each time a new notification arrives.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={blockNotificationSound}
                className="rounded-md px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Don&apos;t allow
              </button>
              <button
                type="button"
                onClick={allowNotificationSound}
                className="rounded-md bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700"
              >
                Allow
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
