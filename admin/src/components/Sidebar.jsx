import React, { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { STORE_URL } from '../utils/storeUrl';
import { useDispatch } from 'react-redux';
import api from '../lib/axios';
import socket from '../lib/socket';
import {
  LayoutDashboard,
  Users,
  UserCheck,
  Shield,
  Package,
  FolderTree,
  ShoppingBag,
  Percent,
  Image,
  LayoutGrid,
  Video,
  Shirt,
  BookOpen,
  MessageSquare,
  CreditCard,
  RotateCcw,
  BarChart3,
  ExternalLink,
  Store,
  LogOut,
  Search,
  Sparkles,
  ChevronRight,
  Truck,
  Settings,
  Bell,
  Star,
  Zap,
} from 'lucide-react';
import AdminLogo from './AdminLogo';
import { logout } from '../features/auth/authSlice';

const text = {
  section: 'px-3 text-[11px] font-medium uppercase tracking-wide text-slate-400',
  link: 'text-[13px] font-medium leading-5',
  badge: 'px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide rounded-md',
  search:
    'w-full bg-slate-50 border border-slate-200 pl-8 pr-3 py-1.5 text-[13px] font-normal text-slate-700 placeholder:font-normal placeholder-slate-400 focus:outline-none focus:border-slate-400 rounded-lg',
  action: 'text-[12px] font-medium',
};

const NAV_GROUPS = [
  {
    title: 'MAIN',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/activity', label: 'Activity Log', icon: Bell, keywords: 'notifications activity history alerts orders users' },
    ],
  },
  {
    title: 'CUSTOMERS',
    items: [
      { to: '/customers', label: 'Customers', icon: Users, keywords: 'customers buyers users accounts clients' },
    ],
  },
  {
    title: 'CATALOG & ORDERS',
    items: [
      { to: '/products', label: 'Products', icon: Package },
      { to: '/categories', label: 'Categories', icon: FolderTree },
      { to: '/orders', label: 'Orders', icon: ShoppingBag },
      { to: '/shiprocket', label: 'Shiprocket Logistics', icon: Truck, keywords: 'shiprocket courier awb label manifest pickup tracking ndr shipping' },
      { to: '/reviews', label: 'Product Reviews', icon: Star, keywords: 'reviews ratings customer feedback comments product reviews' },
    ],
  },
  {
    title: 'MARKETING & CONTENT',
    items: [
      { to: '/creators', label: 'Creators & Affiliates', icon: Sparkles },
      { to: '/coupons', label: 'Coupons', icon: Percent },
      { to: '/offers', label: 'Product Offers', icon: Zap, keywords: 'available offers product page discounts promo strip' },
      { to: '/banners', label: 'Banners', icon: Image },
      { to: '/card-sliders', label: 'Shop By Category', icon: LayoutGrid, keywords: 'card slider categories homepage rail shop by category' },
      { to: '/homepage-showcase', label: 'Showcase & Instagram', icon: Shirt, keywords: 'workout top picks peak performance nocta collection interactive editorial homepage showcase banner instagram banner redirect' },
      { to: '/happy-customers', label: 'Happy Customers Reviews', icon: Star, keywords: 'happy customers reviews testimonials our happy customers homepage' },
      { to: '/reels', label: 'Reels Manager', icon: Video },
      { to: '/blogs', label: 'Blog & Stories', icon: BookOpen },
    ],
  },
  {
    title: 'SUPPORT & SERVICE',
    items: [
      { to: '/contact-messages', label: 'Customer Messages', icon: MessageSquare },
      { to: '/returns', label: 'Returns', icon: RotateCcw },
    ],
  },
  {
    title: 'FINANCE & REPORTS',
    items: [
      { to: '/payments', label: 'Payments', icon: CreditCard },
      { to: '/reports', label: 'Reports', icon: BarChart3 },
    ],
  },
  {
    title: 'STORE CONFIGURATION',
    items: [
      { to: '/settings/team', label: 'Team & Admins Settings', icon: Shield, keywords: 'team admin staff settings members permissions roles users' },
      { to: '/settings/notifications', label: 'Email & Alerts Settings', icon: Bell },
      { to: '/settings/delivery', label: 'Delivery & Policy Settings', icon: Truck },
    ],
  },
];

export default function Sidebar() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [navSearch, setNavSearch] = useState('');
  const [creatorCounts, setCreatorCounts] = useState({ coupon: 0, payout: 0 });

  useEffect(() => {
    let active = true;
    api.get('/creators/admin/list', { params: { limit: 1 }, skipLoader: true, skipErrorToast: true })
      .then((res) => {
        if (!active) return;
        const d = res.data?.data || {};
        setCreatorCounts({
          coupon: Number(d.pendingCouponRequests) || 0,
          payout: Number(d.pendingPayoutRequests) || 0,
        });
      })
      .catch(() => {});

    const onPayout = (data) => {
      setCreatorCounts((prev) => ({ ...prev, payout: Number(data?.pendingCount) || prev.payout + 1 }));
    };
    const onCoupon = (data) => {
      setCreatorCounts((prev) => ({ ...prev, coupon: Number(data?.pendingCount) || prev.coupon + 1 }));
    };
    const onCountsUpdated = (data) => {
      setCreatorCounts((prev) => ({
        coupon: data?.pendingCouponRequests !== undefined ? Number(data.pendingCouponRequests) || 0 : prev.coupon,
        payout: data?.pendingPayoutRequests !== undefined ? Number(data.pendingPayoutRequests) || 0 : prev.payout,
      }));
    };
    const onLocalCounts = (e) => {
      const detail = e?.detail || {};
      onCountsUpdated(detail);
    };

    socket.on('payout_requested', onPayout);
    socket.on('coupon_requested', onCoupon);
    socket.on('creator_counts_updated', onCountsUpdated);
    window.addEventListener('ama-creator-counts', onLocalCounts);
    return () => {
      active = false;
      socket.off('payout_requested', onPayout);
      socket.off('coupon_requested', onCoupon);
      socket.off('creator_counts_updated', onCountsUpdated);
      window.removeEventListener('ama-creator-counts', onLocalCounts);
    };
  }, []);

  const totalCreatorRequests = creatorCounts.coupon + creatorCounts.payout;

  const handleLogout = () => {
    dispatch(logout());
    navigate('/login');
  };

  // Filter items based on sidebar search input
  const filteredGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      const q = navSearch.toLowerCase().trim();
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        (item.keywords && item.keywords.toLowerCase().includes(q))
      );
    }),
  })).filter((group) => group.items.length > 0);

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-slate-200 bg-white shadow-xs select-none">
      {/* 1. Brand Header */}
      <div className="flex h-20 items-center justify-center border-b border-slate-100 px-5 py-3">
        <AdminLogo size="md" />
      </div>

      {/* 2. Quick Menu Search */}
      <div className="px-3.5 pt-3 pb-1">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            placeholder="Quick search menu..."
            className={text.search}
          />
        </div>
      </div>

      {/* 3. Grouped Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5 scrollbar-thin">
        {filteredGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            <h4 className={text.section}>
              {group.title}
            </h4>
            <div className="space-y-0.5">
              {group.items.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={`${to}-${label}`}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `group flex items-center justify-between rounded-xl px-3 py-2 ${text.link} transition-colors duration-200 ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-xs border-l-4 border-[#facc15]'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                            isActive ? 'text-[#facc15]' : 'text-slate-400 group-hover:text-slate-700'
                          }`}
                        />
                        <span className="truncate">{label}</span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {to === '/creators' && totalCreatorRequests > 0 && (
                          <span className="inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-rose-600 px-1.5 text-[10px] font-black text-white">
                            {totalCreatorRequests}
                          </span>
                        )}
                        {isActive && <div className="h-1.5 w-1.5 rounded-full bg-[#facc15] shrink-0" />}
                      </div>
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-100 p-3.5 bg-slate-50/50">
        {/* Store Link & Logout Buttons */}
        <div className="grid grid-cols-2 gap-2">
          <a
            href={STORE_URL}
            target="_blank"
            rel="noreferrer"
            className={`flex items-center justify-center gap-1.5 rounded-lg bg-indigo-50 border border-indigo-100 py-2 px-2 ${text.action} text-indigo-700 hover:bg-indigo-100 transition`}
            title="Open Customer Store"
          >
            <Store className="h-3.5 w-3.5 text-indigo-600" />
            <span>Store</span>
            <ExternalLink className="h-3 w-3 text-indigo-400" />
          </a>

          <button
            onClick={handleLogout}
            className={`flex items-center justify-center gap-1.5 rounded-lg bg-rose-50 border border-rose-100 py-2 px-2 ${text.action} text-rose-600 hover:bg-rose-100 transition`}
            title="Logout from Admin"
          >
            <LogOut className="h-3.5 w-3.5 text-rose-600" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
