import React, { useState, useEffect, useRef, useMemo } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  ShoppingBag,
  Heart,
  User,
  Menu,
  X,
  Bell,
  Package,
  MapPin,
  LogOut,
  ChevronDown,
  ArrowRight,
  Truck,
  Headphones,
  Sparkles,
  MessageCircle,
} from "lucide-react";
import { logout, checkAuth } from "../features/auth/authSlice";
import { fetchCart, openDrawer } from "../features/cart/cartSlice";
import { fetchWishlist } from "../features/wishlist/wishlistSlice";
import { fetchCategories } from "../features/products/productsSlice";
import {
  fetchNotifications,
  markNotificationRead,
} from "../features/notifications/notificationsSlice";
import AuthPopupModal from "./AuthPopupModal";
import socket, { joinUserRoom } from "../lib/socket";
import toast from "../utils/toast";
import api from "../lib/axios";

// Social Media marks for navigation drawer
const FacebookIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5 3.66 9.15 8.44 9.94v-7.03H7.9v-2.9h2.54V9.85c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.23.2 2.23.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.44 2.9h-2.34V22c4.78-.79 8.44-4.94 8.44-9.94Z" />
  </svg>
);
const InstagramIcon = (props) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    {...props}
  >
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none" />
  </svg>
);
const YoutubeIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path d="M23 12s0-3.6-.46-5.3a2.9 2.9 0 0 0-2-2C18.9 4.2 12 4.2 12 4.2s-6.9 0-8.54.5a2.9 2.9 0 0 0-2 2C1 8.4 1 12 1 12s0 3.6.46 5.3a2.9 2.9 0 0 0 2 2c1.64.5 8.54.5 8.54.5s6.9 0 8.54-.5a2.9 2.9 0 0 0 2-2C23 15.6 23 12 23 12ZM9.8 15.5v-7l6 3.5-6 3.5Z" />
  </svg>
);

const MEGA_MENU_DATA = {
  SHOP: {
    title: "Explore AMA YAAR Collection",
    columns: [
      {
        heading: "Topwear",
        items: [
          {
            name: "Oversized T-Shirts",
            to: "/products?category=oversized-printed",
          },
          {
            name: "Acid Wash Fits",
            to: "/products?category=sleeveless-acid-wash",
          },
          { name: "Graphic & Anime Tees", to: "/products?search=graphic" },
          { name: "Polo & Henley Tees", to: "/products?category=polo-t-shirt" },
          {
            name: "Heavyweight (240+ GSM)",
            to: "/products?search=heavyweight",
          },
          { name: "Street Hoodies & Sweats", to: "/products?search=hoodie" },
        ],
      },
      {
        heading: "Bottomwear & Sets",
        items: [
          { name: "6-Pocket Cargo Pants", to: "/products?search=cargo" },
          { name: "Baggy Denim Jeans", to: "/products?search=jeans" },
          { name: "Oversized Street Shorts", to: "/products?search=shorts" },
          {
            name: "Parachute & Track Pants",
            to: "/products?search=trackpants",
          },
          { name: "Co-ord Track Sets", to: "/products?search=coord" },
          { name: "Fleece Loungewear", to: "/products?search=joggers" },
        ],
      },
      {
        heading: "Curated Drops",
        items: [
          { name: "New Arrivals 2026", to: "/products?isNewArrival=true" },
          { name: "Top Rated Best Sellers", to: "/products?isBestSeller=true" },
          { name: "Under ₹999 Steals", to: "/products?maxPrice=999" },
          {
            name: "Drop Shoulder Essentials",
            to: "/products?search=drop+shoulder",
          },
          { name: "Monochrome Black & White", to: "/products?search=black" },
          { name: "View All Fits", to: "/products" },
        ],
      },
    ],
    promos: [
      {
        title: "SUMMER DROP 2026",
        subtitle: "Heavyweight 240 GSM Oversized",
        image: "/cardaut2.png",
        to: "/products?sort=newest",
      },
      {
        title: "VIRAL ACID WASH",
        subtitle: "The Signature Vintage Wash Look",
        image: "/model01.png",
        to: "/products?search=acid+wash",
      },
    ],
  },
  MEN: {
    title: "Men's Streetwear Collection",
    columns: [
      {
        heading: "Men Topwear",
        items: [
          {
            name: "Oversized Graphic Tees",
            to: "/products?search=oversized&category=men",
          },
          { name: "Acid Wash Distressed", to: "/products?search=acid+wash" },
          { name: "Heavyweight Boxy Tees", to: "/products?search=heavyweight" },
          {
            name: "Textured Henley & Polos",
            to: "/products?category=polo-t-shirt",
          },
          { name: "Gym & Pump Covers", to: "/products?search=gym" },
          { name: "Street Jackets & Sweats", to: "/products?search=jacket" },
        ],
      },
      {
        heading: "Men Bottomwear",
        items: [
          { name: "Utility Cargo Pants", to: "/products?search=cargo" },
          { name: "Baggy 90s Skater Jeans", to: "/products?search=jeans" },
          { name: "Raw Edge Sweat Shorts", to: "/products?search=shorts" },
          { name: "Heavy Fleece Joggers", to: "/products?search=joggers" },
          { name: "Relaxed Parachute Pants", to: "/products?search=parachute" },
        ],
      },
      {
        heading: "Aesthetic Fits",
        items: [
          { name: "Drop Shoulder Cuts", to: "/products?search=drop+shoulder" },
          { name: "Cyberpunk & Anime", to: "/products?search=anime" },
          { name: "Minimalist Clean Fits", to: "/products?search=minimal" },
          { name: "All Black Everything", to: "/products?search=black" },
          { name: "Explore Men's Shop", to: "/products?category=men" },
        ],
      },
    ],
    promos: [
      {
        title: "MEN'S URBAN FIT DROP",
        subtitle: "Engineered for Comfort & Raw Style",
        image: "/boys.png",
        to: "/products?category=men",
      },
    ],
  },
  WOMEN: {
    title: "Women's Streetwear Collection",
    columns: [
      {
        heading: "Women Topwear",
        items: [
          { name: "Crop Oversized Tees", to: "/products?search=crop" },
          { name: "Ribbed Baby Tees", to: "/products?search=baby+tee" },
          {
            name: "Boyfriend Oversized Fits",
            to: "/products?search=oversized",
          },
          { name: "Cropped Zip Hoodies", to: "/products?search=hoodie" },
          { name: "Street Chic Corset Tops", to: "/products?search=top" },
          { name: "Graphic Back-Print Tees", to: "/products?search=graphic" },
        ],
      },
      {
        heading: "Women Bottomwear",
        items: [
          { name: "High-Waist Baggy Cargos", to: "/products?search=cargo" },
          { name: "Wide-Leg Street Jeans", to: "/products?search=jeans" },
          { name: "Pleated Street Skirts", to: "/products?search=skirt" },
          { name: "Relaxed Baggy Sweats", to: "/products?search=joggers" },
          { name: "Biker Shorts & Active", to: "/products?search=shorts" },
        ],
      },
      {
        heading: "Aesthetic & Vibes",
        items: [
          { name: "Y2K Retro Aesthetic", to: "/products?search=y2k" },
          { name: "Pastel Tone Fits", to: "/products?search=pastel" },
          {
            name: "Airport Loungewear Sets",
            to: "/products?search=loungewear",
          },
          { name: "College Street Casuals", to: "/products?search=casual" },
          { name: "Explore Women's Shop", to: "/products?category=women" },
        ],
      },
    ],
    promos: [
      {
        title: "WOMEN'S EXCLUSIVE DROP",
        subtitle: "Effortless Cool & Chic Fits",
        image: "/fashion-model.jpg",
        to: "/products?category=women",
      },
    ],
  },
  TRENDING: {
    title: "Trending Fits & Most Wanted",
    columns: [
      {
        heading: "What's Viral",
        items: [
          { name: "Viral Acid Wash Series", to: "/products?search=acid+wash" },
          {
            name: "Heavyweight 280 GSM Drop",
            to: "/products?search=heavyweight",
          },
          { name: "Cyber Anime Back-Prints", to: "/products?search=anime" },
          { name: "Top Rated by 10,000+ Yaars", to: "/products?minRating=4" },
          { name: "Drop Shoulder Oversized", to: "/products?search=oversized" },
        ],
      },
      {
        heading: "By Style Vibe",
        items: [
          { name: "Quiet Luxury Minimalist", to: "/products?search=minimal" },
          { name: "Vintage 90s Faded Grunge", to: "/products?search=vintage" },
          { name: "Gym Pump Cover Staples", to: "/products?search=gym" },
          { name: "Urban Skater Casuals", to: "/products?search=skater" },
          { name: "Monochrome Streetwear", to: "/products?search=black" },
        ],
      },
      {
        heading: "Offers & Special Deals",
        items: [
          { name: "Sign Up - Flat 50% Off", to: "/register" },
          { name: "Under ₹799 Flash Deals", to: "/products?maxPrice=799" },
          {
            name: "Clearance Vault (Up to 60%)",
            to: "/products?minDiscount=40",
          },
          { name: "Free Shipping on All Prepaid", to: "/products" },
          { name: "Explore All Trending", to: "/products?isTrending=true" },
        ],
      },
    ],
    promos: [
      {
        title: "VIRAL ON INSTAGRAM",
        subtitle: "Fits Taking Over Your Daily Feed",
        image: "/cardauto.png",
        to: "/products?isTrending=true",
      },
    ],
  },
  CATEGORIES: {
    title: "Browse All Categories",
    columns: [
      {
        heading: "Topwear Categories",
        items: [
          {
            name: "Oversized Printed Tees",
            to: "/products?category=oversized-printed",
          },
          {
            name: "Sleeveless Acid Wash",
            to: "/products?category=sleeveless-acid-wash",
          },
          { name: "Polo T-Shirts", to: "/products?category=polo-t-shirt" },
          { name: "Henley T-Shirts", to: "/products?category=henley-t-shirt" },
          { name: "Heavyweight Hoodies", to: "/products?search=hoodie" },
        ],
      },
      {
        heading: "Bottomwear & Pants",
        items: [
          { name: "Street Cargos", to: "/products?search=cargo" },
          { name: "Baggy Jeans", to: "/products?search=jeans" },
          { name: "Casual Shorts", to: "/products?search=shorts" },
          { name: "Fleece Joggers", to: "/products?search=joggers" },
          { name: "Parachute Pants", to: "/products?search=parachute" },
        ],
      },
      {
        heading: "Specialty Collections",
        items: [
          { name: "Co-ord Twin Sets", to: "/products?search=coord" },
          { name: "Gym & Activewear", to: "/products?search=gym" },
          { name: "Caps & Accessories", to: "/products?search=caps" },
          { name: "Limited Drops", to: "/products?isNewArrival=true" },
          { name: "All Categories Index", to: "/products" },
        ],
      },
    ],
    promos: [
      {
        title: "EXPLORE ALL CATEGORIES",
        subtitle: "Curated For Ultimate Street Presence",
        image: "/model03.png",
        to: "/products",
      },
    ],
  },
  STORIES: {
    title: "AMA YAAR Stories & Culture",
    columns: [
      {
        heading: "Lookbooks & Drops",
        items: [
          {
            name: "Lookbook 2026: Style Ka Lafda",
            to: "/products?sort=newest",
          },
          {
            name: "Acid Wash: From Dye To Fit",
            to: "/products?search=acid+wash",
          },
          {
            name: "Behind The Scenes: Artwork Drops",
            to: "/products?search=graphic",
          },
        ],
      },
      {
        heading: "Culture & Community",
        items: [
          { name: "#AMAYAARFits: Community Spotlight", to: "/account/orders" },
          {
            name: "Why 240+ GSM Heavyweight Cotton?",
            to: "/products?search=heavyweight",
          },
          { name: "Fair Trade & Sustainable Making", to: "/products" },
        ],
      },
      {
        heading: "Customer Stories",
        items: [
          { name: "Over 50,000+ Yaars Satisfied", to: "/products?minRating=4" },
          { name: "Styling Guides & Fit Tips", to: "/products" },
          { name: "Join The VIP Yaar Club", to: "/register" },
        ],
      },
    ],
    promos: [
      {
        title: "THE 2026 STREET LOOKBOOK",
        subtitle: "Bold fits, heavyweight fabrics, unfiltered vibes",
        image: "/cardaut03.png",
        to: "/products",
      },
    ],
  },
};

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();

  const { user, isAuthenticated } = useSelector((state) => state.auth);
  const { itemCount } = useSelector((state) => state.cart);
  const { items: wishlistItems } = useSelector((state) => state.wishlist);
  const { notifications, unreadCount } = useSelector(
    (state) => state.notifications,
  );
  const { categories } = useSelector((state) => state.products);

  const [searchQuery, setSearchQuery] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [supportPhone, setSupportPhone] = useState("+91 98765 43210 / +91 88000 11223");
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);
  const [activeMegaMenu, setActiveMegaMenu] = useState(null);
  const [mobileExpandedSection, setMobileExpandedSection] = useState(null);

  useEffect(() => {
    api.get("/settings/delivery", { skipLoader: true })
      .then((res) => {
        const phone = res.data?.data?.contactPhone;
        if (phone) setSupportPhone(phone);
      })
      .catch(() => {});
  }, []);

  const whatsappNumber = (() => {
    const digits = supportPhone.split("/")[0].replace(/\D/g, "");
    return digits.length === 10 ? `91${digits}` : digits;
  })();
  const whatsappHref = whatsappNumber
    ? `https://wa.me/${whatsappNumber}`
    : "https://wa.me/919876543210";
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 25);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const handleOpenAuth = () => setAuthModalOpen(true);
    window.addEventListener("open-auth-modal", handleOpenAuth);
    return () => window.removeEventListener("open-auth-modal", handleOpenAuth);
  }, []);

  useEffect(() => {
    if (!isAuthenticated && !sessionStorage.getItem("auth_popup_shown")) {
      const params = new URLSearchParams(window.location.search);
      if (params.get("ref") || params.get("creator")) return undefined;
      const timer = setTimeout(() => {
        setAuthModalOpen(true);
        sessionStorage.setItem("auth_popup_shown", "true");
      }, 800);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isAuthenticated]);

  const userMenuRef = useRef(null);
  const notifMenuRef = useRef(null);
  const leaveTimeoutRef = useRef(null);

  useEffect(() => {
    dispatch(checkAuth());
    dispatch(fetchCategories());
  }, [dispatch]);

  useEffect(() => {
    if (isAuthenticated) {
      dispatch(fetchCart());
      dispatch(fetchWishlist());
      dispatch(fetchNotifications());

      if (user?._id) {
        joinUserRoom(user._id);

        const handleLiveOrderUpdate = () => {
          dispatch(fetchNotifications());
        };
        const handleReceiptReady = (payload) => {
          dispatch(fetchNotifications());
          const number = payload?.orderNumber || 'your order';
          toast.success(
            payload?.emailed
              ? `Receipt for #${number} is ready. We also sent it to your email.`
              : `Receipt for #${number} is ready. Download it from your orders.`
          );
        };

        socket.on('order_status_updated', handleLiveOrderUpdate);
        socket.on('order_receipt_ready', handleReceiptReady);

        return () => {
          socket.off('order_status_updated', handleLiveOrderUpdate);
          socket.off('order_receipt_ready', handleReceiptReady);
        };
      }
    }
  }, [dispatch, isAuthenticated, user?._id]);

  useEffect(() => {
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
    setNotifMenuOpen(false);
    setActiveMegaMenu(null);
  }, [location.pathname]);

  useEffect(() => {
    const handler = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target))
        setUserMenuOpen(false);
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target))
        setNotifMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleMouseEnter = (key) => {
    if (leaveTimeoutRef.current) {
      clearTimeout(leaveTimeoutRef.current);
      leaveTimeoutRef.current = null;
    }
    setNotifMenuOpen(false);
    setUserMenuOpen(false);
    setActiveMegaMenu(key);
  };

  const handleMouseLeave = () => {
    leaveTimeoutRef.current = setTimeout(() => {
      setActiveMegaMenu(null);
    }, 180);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/products?search=${encodeURIComponent(searchQuery.trim())}`);
      setActiveMegaMenu(null);
    }
  };

  const handleLogout = () => {
    dispatch(logout());
    navigate("/");
  };

  const leftNavLinks = useMemo(() => {
    const base = [
      { key: "SHOP", label: "SHOP", to: "/products" },
      { key: "CATEGORIES", label: "CATEGORIES", to: "/products" },
      { key: "TRENDING", label: "TRENDING", to: "/products?isTrending=true" },
    ];

    if (categories && categories.length > 0) {
      const rootCats = categories.filter(
        (c) => !c.parent && c.isActive !== false,
      );

      if (rootCats.length > 0) {
        const dynamicCatLinks = rootCats.map((root) => ({
          key: `CAT_${root._id}`,
          label: root.name.toUpperCase(),
          to: `/products?category=${root.slug}`,
        }));

        return [base[0], base[1], ...dynamicCatLinks, base[2]];
      }
    }

    return base;
  }, [categories]);

  const rightNavLinks = [
    { key: "CREATORS", label: "CREATORS", to: "/pages/creators" },
    { key: "STORIES", label: "STORIES", to: "/blog" },
  ];

  const allMenuData = useMemo(() => {
    const categoriesMenu = { ...MEGA_MENU_DATA.CATEGORIES };
    const dynamicMenus = {};

    if (categories && categories.length > 0) {
      const rootCats = categories.filter(
        (c) => !c.parent && c.isActive !== false,
      );
      const subCats = categories.filter(
        (c) => c.parent && c.isActive !== false,
      );

      if (rootCats.length > 0) {
        const catCols = [];
        rootCats.forEach((root) => {
          const children = subCats.filter(
            (sub) =>
              (sub.parent?._id || sub.parent)?.toString() ===
              root._id?.toString(),
          );

          if (children.length > 5) {
            const half = Math.ceil(children.length / 2);
            catCols.push({
              heading: root.name,
              items: children.slice(0, half).map((ch) => ({
                name: ch.name,
                to: `/products?category=${ch.slug}`,
              })),
            });
            catCols.push({
              heading: `${root.name} Essentials`,
              items: children.slice(half).map((ch) => ({
                name: ch.name,
                to: `/products?category=${ch.slug}`,
              })),
            });
          } else {
            catCols.push({
              heading: root.name,
              items:
                children.length > 0
                  ? children.map((ch) => ({
                    name: ch.name,
                    to: `/products?category=${ch.slug}`,
                  }))
                  : [
                    {
                      name: `Explore ${root.name}`,
                      to: `/products?category=${root.slug}`,
                    },
                  ],
            });
          }
        });
        categoriesMenu.columns = catCols;

        rootCats.forEach((root) => {
          const children = subCats.filter(
            (sub) =>
              (sub.parent?._id || sub.parent)?.toString() ===
              root._id?.toString(),
          );

          const columns = [];
          if (children.length > 0) {
            const chunkSize = Math.max(3, Math.ceil(children.length / 3));
            for (let i = 0; i < children.length; i += chunkSize) {
              const chunk = children.slice(i, i + chunkSize);
              const colIdx = Math.floor(i / chunkSize) + 1;
              columns.push({
                heading:
                  colIdx === 1
                    ? `${root.name} Categories`
                    : `More ${root.name}`,
                items: chunk.map((ch) => ({
                  name: ch.name,
                  to: `/products?category=${ch.slug}`,
                })),
              });
            }
          } else {
            columns.push({
              heading: root.name,
              items: [
                {
                  name: `All ${root.name} Fits`,
                  to: `/products?category=${root.slug}`,
                },
              ],
            });
          }

          dynamicMenus[`CAT_${root._id}`] = {
            title: `${root.name} Collection`,
            headingName: root.name,
            slug: root.slug,
            columns,
            promos: [
              {
                title: root.name.toUpperCase(),
                subtitle: `Explore ${root.name} Collection`,
                image: root.image || root.banner || "/fashion-model.jpg",
                to: `/products?category=${root.slug}`,
              },
            ],
          };
        });
      } else {
        categoriesMenu.columns = [
          {
            heading: "All Categories",
            items: categories.map((cat) => ({
              name: cat.name,
              to: `/products?category=${cat.slug}`,
            })),
          },
        ];
      }
    } else {
      categoriesMenu.columns = [
        {
          heading: "Categories",
          items: [{ name: "Explore All Products", to: "/products" }],
        },
      ];
    }

    return {
      ...MEGA_MENU_DATA,
      CATEGORIES: categoriesMenu,
      ...dynamicMenus,
    };
  }, [categories]);

  const currentMenuData = activeMegaMenu ? allMenuData[activeMegaMenu] : null;

  const isHome = location.pathname === "/";

  return (
    <>
      <header
        className={`z-50 w-full transition-all duration-300 ${isHome
            ? "fixed top-0 inset-x-0 bg-black/10 backdrop-blur-[1px] text-white border-b border-transparent shadow-none"
            : "sticky top-0 bg-neutral-950 text-white border-b border-transparent shadow-xs"
          }`}
      >
        {/* Main Nav Bar with container padding */}
        <nav className="relative">
          <div className="relative mx-auto max-w-[1480px] px-3 sm:px-6 lg:px-12 flex items-center justify-between py-2 sm:py-3.5">
            {/* Left: Hamburger menu toggle */}
            <div className="flex items-center z-20 shrink-0 sm:min-w-[140px] md:min-w-[160px]">
              <button
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="rounded-full p-1.5 sm:p-2 transition cursor-pointer text-white hover:bg-white/10"
                aria-label="Toggle navigation menu"
              >
                {mobileMenuOpen ? (
                  <X className="h-5 w-5 sm:h-6 sm:w-6 stroke-[2]" />
                ) : (
                  <Menu className="h-5 w-5 sm:h-6 sm:w-6 stroke-[2]" />
                )}
              </button>
            </div>

            {/* Center: Brand Logo - Always perfectly centered across phone and desktop viewports */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-auto z-10 flex items-center justify-center">
              <Link
                to="/"
                className="flex items-center leading-none group transition-transform duration-200 hover:scale-[1.02]"
              >
                <img
                  src="/logo.png"
                  alt="AMA YAAR"
                  className="h-6 sm:h-10 md:h-11 max-w-[110px] sm:max-w-none w-auto object-contain transition-all group-hover:opacity-90"
                />
              </Link>
            </div>

            {/* Right: Search, Notifications, User, Cart */}
            <div className="flex items-center justify-end gap-1 sm:gap-2.5 md:gap-3.5 transition-colors text-white z-20 shrink-0 sm:min-w-[140px] md:min-w-[160px]">
              {/* Search Toggle Button */}
              <button
                onClick={() => setSearchOpen((v) => !v)}
                className="flex items-center p-1 sm:p-1.5 rounded-full transition cursor-pointer text-white hover:text-white/80 hover:bg-white/10"
                aria-label="Search"
                title="Search fits"
              >
                <Search className="h-4.5 w-4.5 sm:h-5 sm:w-5 stroke-[2]" />
              </button>


              {/* Notifications */}
              {isAuthenticated && (
                <div className="relative hidden sm:block" ref={notifMenuRef}>
                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      setNotifMenuOpen((v) => !v);
                    }}
                    className="relative p-1 sm:p-1.5 rounded-full transition cursor-pointer text-white hover:text-white/80 hover:bg-white/10"
                    title="Notifications"
                  >
                    <Bell className="h-4.5 w-4.5 sm:h-5 sm:w-5 stroke-[2]" />
                    {unreadCount > 0 && (
                      <span className="absolute top-0.5 right-0.5 h-2 w-2 rounded-full bg-[#e11d48] ring-2 ring-neutral-900" />
                    )}
                  </button>

                  {notifMenuOpen && (
                    <div className="absolute right-0 mt-3 w-80 bg-white p-3 shadow-xl border border-neutral-200 z-[60] text-black animate-in fade-in zoom-in-95 duration-150">
                      <div className="flex items-center justify-between border-b border-black/10 pb-2">
                        <h4 className="text-sm font-bold text-black">
                          Notifications
                        </h4>
                        {unreadCount > 0 && (
                          <button
                            onClick={() =>
                              dispatch(markNotificationRead("all"))
                            }
                            className="text-xs font-semibold text-black/60 hover:underline"
                          >
                            Mark all read
                          </button>
                        )}
                      </div>
                      <div className="max-h-64 divide-y divide-black/5 overflow-y-auto py-1">
                        {notifications.length === 0 ? (
                          <p className="py-4 text-center text-xs text-black/40">
                            No notifications
                          </p>
                        ) : (
                          notifications.slice(0, 5).map((n) => (
                            <div
                              key={n._id}
                              onClick={() => {
                                dispatch(markNotificationRead(n._id));
                                setNotifMenuOpen(false);
                                navigate('/account/notifications');
                              }}
                              className="cursor-pointer p-2.5 text-xs transition hover:bg-neutral-100 bg-white"
                            >
                              <p className="font-semibold text-black">
                                {n.title}
                              </p>
                              <p className="mt-0.5 text-black/60">
                                {n.message}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                      <div className="border-t border-black/10 pt-2 text-center">
                        <Link
                          to="/account/notifications"
                          onClick={() => setNotifMenuOpen(false)}
                          className="text-xs font-bold text-black hover:underline inline-flex items-center gap-1"
                        >
                          <span>View all notifications</span>
                          {notifications.length > 5 && (
                            <span className="rounded bg-neutral-100 text-neutral-800 px-1.5 py-0.2 text-[10px] font-mono font-bold">
                              {notifications.length}
                            </span>
                          )}
                          <span>&rarr;</span>
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* User Profile / Phone OTP Login Popup */}
              {isAuthenticated ? (
                <div className="relative hidden sm:block" ref={userMenuRef}>
                  <button
                    onClick={() => {
                      setNotifMenuOpen(false);
                      setUserMenuOpen((v) => !v);
                    }}
                    className="flex items-center gap-1 p-1 sm:p-1.5 rounded-full transition cursor-pointer text-white hover:text-white/80 hover:bg-white/10"
                  >
                    <User className="h-4.5 w-4.5 sm:h-5 sm:w-5 stroke-[2]" />
                    <ChevronDown className="hidden h-3 w-3 sm:block text-white/70" />
                  </button>

                  {userMenuOpen && (
                    <div className="absolute right-0 mt-3 w-56 bg-white p-2.5 shadow-xl border border-neutral-200 z-[60] text-black animate-in fade-in zoom-in-95 duration-150">
                      <div className="p-3 bg-neutral-100 mb-1.5">
                        <p className="truncate text-xs font-black text-neutral-900 tracking-tight">
                          {user?.name}
                        </p>
                        <p className="truncate text-[11px] font-medium text-neutral-500 mt-0.5">
                          {user?.email || user?.phone}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <Link
                          to="/account/profile"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-neutral-800 hover:bg-neutral-100 hover:text-black transition"
                        >
                          <User className="h-4 w-4 text-neutral-600" /> My
                          Profile
                        </Link>
                        <Link
                          to="/account/orders"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-neutral-800 hover:bg-neutral-100 hover:text-black transition"
                        >
                          <Package className="h-4 w-4 text-neutral-600" /> My Orders
                        </Link>
                        <Link
                          to="/track"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-amber-600 hover:bg-amber-50 hover:text-amber-700 transition"
                        >
                          <Truck className="h-4 w-4 text-amber-600" /> Track Order
                        </Link>
                        <Link
                          to="/creator/dashboard"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-amber-500 hover:bg-neutral-900 bg-neutral-950 rounded-lg mx-1 my-1 transition"
                        >
                          <Sparkles className="h-4 w-4 text-amber-400" /> Creator Studio
                        </Link>
                        <Link
                          to="/customer-support"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-neutral-800 hover:bg-neutral-100 hover:text-black transition"
                        >
                          <Headphones className="h-4 w-4 text-neutral-600" /> Customer Support
                        </Link>
                        <button
                          onClick={() => {
                            setUserMenuOpen(false);
                            handleLogout();
                          }}
                          className="flex w-full items-center gap-2.5 px-3 py-2.5 text-xs font-bold text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                        >
                          <LogOut className="h-4 w-4 text-rose-600" /> Sign Out
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  onClick={() => setAuthModalOpen(true)}
                  className="hidden sm:inline-flex p-1 sm:p-1.5 rounded-full transition cursor-pointer text-white hover:text-white/80 hover:bg-white/10"
                  title="Sign In / Sign Up"
                  aria-label="Sign In"
                >
                  <User className="h-4.5 w-4.5 sm:h-5 sm:w-5 stroke-[2]" />
                </button>
              )}

              {/* Shopping Bag / Cart */}
              <button
                type="button"
                onClick={() => dispatch(openDrawer())}
                className="relative flex items-center p-1 sm:p-1.5 rounded-full transition cursor-pointer text-white hover:text-white/80 hover:bg-white/10"
                title="Cart"
              >
                <ShoppingBag className="h-4.5 w-4.5 sm:h-5 sm:w-5 stroke-[2]" />
                {itemCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-black bg-white text-black shadow-xs">
                    {itemCount}
                  </span>
                )}
              </button>


            </div>
          </div>
        </nav>
      </header>

      {/* Slide-over Categories & Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-[90] flex">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            />

            {/* Drawer Panel */}
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="relative z-10 flex h-[100dvh] max-h-[100dvh] w-full max-w-md flex-col overflow-hidden bg-white shadow-2xl"
            >
              {/* Drawer Top Header */}
              <div className="flex shrink-0 items-center justify-between px-6 py-4 border-b border-neutral-100 bg-white z-20">
                <Link to="/" onClick={() => setMobileMenuOpen(false)}>
                  <img
                    src="/logo-black.png"
                    alt="AMA YAAR"
                    className="h-9 w-auto object-contain"
                  />
                </Link>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 text-neutral-800 hover:text-black rounded-full hover:bg-neutral-100 transition cursor-pointer"
                  aria-label="Close menu"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>

              {/* Drawer Search Input */}
              <div className="shrink-0 px-6 pt-4 pb-1">
                <form
                  onSubmit={(e) => {
                    handleSearch(e);
                    setMobileMenuOpen(false);
                  }}
                >
                  <div className="relative flex items-center">
                    <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-neutral-400" />
                    <input
                      type="text"
                      placeholder="Search fits, styles, collections..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full border border-neutral-300 bg-neutral-50 py-2.5 pl-10 pr-9 text-xs font-medium text-black placeholder:text-neutral-400 focus:border-black focus:bg-white focus:outline-none transition"
                    />
                  </div>
                </form>
              </div>

              {/* Clean Direct Navigation Links */}
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-2 pb-4 space-y-1">
                <Link
                  to="/products"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-12 items-center py-3 text-xs sm:text-sm font-black tracking-widest uppercase text-black hover:text-neutral-500 border-b border-neutral-100 transition"
                >
                  SHOP ALL
                </Link>
                <Link
                  to="/products?isNewArrival=true"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-12 items-center py-3 text-xs sm:text-sm font-black tracking-widest uppercase text-black hover:text-neutral-500 border-b border-neutral-100 transition"
                >
                  NEW ARRIVALS
                </Link>
                <Link
                  to="/products?isBestSeller=true"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-12 items-center py-3 text-xs sm:text-sm font-black tracking-widest uppercase text-black hover:text-neutral-500 border-b border-neutral-100 transition"
                >
                  BEST SELLERS
                </Link>
                <Link
                  to="/products?category=oversized-printed"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-12 items-center py-3 text-xs sm:text-sm font-black tracking-widest uppercase text-black hover:text-neutral-500 border-b border-neutral-100 transition"
                >
                  OVERSIZED FITS
                </Link>
                <Link
                  to="/track"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-12 items-center gap-2 py-3 text-xs sm:text-sm font-black tracking-widest uppercase text-amber-700 hover:text-black border-b border-neutral-100 transition"
                >
                  <Truck className="h-4 w-4 text-amber-600" /> TRACK ORDER
                </Link>
                <Link
                  to="/pages/creators"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-12 items-center gap-2 py-3 text-xs sm:text-sm font-black tracking-widest uppercase text-amber-500 hover:text-amber-400 border-b border-neutral-100 transition"
                >
                  <Sparkles className="h-4 w-4 text-amber-500" /> CREATORS PROGRAM
                </Link>
                <Link
                  to="/customer-support"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-12 items-center gap-2 py-3 text-xs sm:text-sm font-black tracking-widest uppercase text-black hover:text-neutral-500 border-b border-neutral-100 transition"
                >
                  <Headphones className="h-4 w-4 text-neutral-700" /> CUSTOMER SUPPORT
                </Link>
              </div>

              {/* Drawer Bottom Auth & Wishlist */}
              <div className="shrink-0 max-h-[34dvh] overflow-y-auto overscroll-contain px-6 py-3 border-t border-neutral-100 bg-neutral-50 space-y-2">
                <Link
                  to="/account/wishlist"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-between px-4 py-2.5 text-xs font-bold text-neutral-800 bg-white border border-neutral-200 hover:border-black transition"
                >
                  <span className="flex items-center gap-2">
                    <Heart className="h-4 w-4" /> My Wishlist
                  </span>
                  {wishlistItems.length > 0 && (
                    <span className="bg-black text-white px-2 py-0.5 text-[10px] font-black">
                      {wishlistItems.length}
                    </span>
                  )}
                </Link>

                {isAuthenticated ? (
                  <div className="space-y-2">
                    <Link
                      to="/account"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-neutral-800 bg-white border border-neutral-200 hover:border-black transition"
                    >
                      <User className="h-4 w-4" /> My Account (
                      {user?.name || user?.phone})
                    </Link>
                    <button
                      onClick={() => {
                        setMobileMenuOpen(false);
                        handleLogout();
                      }}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition cursor-pointer"
                    >
                      <LogOut className="h-4 w-4 text-rose-600" /> Sign Out
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setAuthModalOpen(true);
                    }}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 text-xs font-black uppercase tracking-wider text-white bg-black hover:bg-neutral-900 transition cursor-pointer"
                  >
                    <User className="h-4 w-4" /> Sign In / Sign Up
                  </button>
                )}
                {/* Social Media Links (Matching User Design) */}
                <div className="pt-2">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-400 mb-2.5">
                    Connect With Us
                  </p>
                  <div className="flex items-center gap-3">
                    <a
                      href="https://facebook.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Facebook"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1877f2] text-white shadow-xs transition hover:scale-110 active:scale-95"
                    >
                      <FacebookIcon className="h-4 w-4" />
                    </a>
                    <a
                      href="https://instagram.com/amayaar.in"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Instagram"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-tr from-[#f09433] via-[#e6683c] to-[#bc1888] text-white shadow-xs transition hover:scale-110 active:scale-95"
                    >
                      <InstagramIcon className="h-4 w-4" />
                    </a>
                    <a
                      href="https://youtube.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="YouTube"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[#ff0000] text-white shadow-xs transition hover:scale-110 active:scale-95"
                    >
                      <YoutubeIcon className="h-4 w-4" />
                    </a>
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Chat with support on WhatsApp at ${supportPhone}`}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[#25d366] text-white shadow-xs transition hover:scale-110 active:scale-95"
                    >
                      <MessageCircle className="h-4 w-4" />
                    </a>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>


      {/* Right-Side Search Sidebar Drawer (Bonkers Corner Style) */}
      <AnimatePresence>
        {searchOpen && (
          <div className="fixed inset-0 z-[100] flex justify-end">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSearchOpen(false)}
              className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            />

            {/* Right Side Drawer Panel */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.28, ease: "easeOut" }}
              className="relative z-10 w-full max-w-md bg-white h-full flex flex-col shadow-2xl overflow-y-auto"
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-100 bg-white sticky top-0 z-20">
                <div className="flex items-center gap-2">
                  <Search className="h-4.5 w-4.5 text-black" />
                  <span className="text-xs font-black uppercase tracking-wider text-black">
                    Search Fits
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="p-1.5 text-neutral-500 hover:text-black rounded-full hover:bg-neutral-100 transition cursor-pointer"
                  aria-label="Close search"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Search Form Input */}
              <div className="p-5 border-b border-neutral-100 bg-neutral-50/60">
                <form
                  onSubmit={(e) => {
                    handleSearch(e);
                    setSearchOpen(false);
                  }}
                  className="relative flex items-center"
                >
                  <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-neutral-400" />
                  <input
                    type="text"
                    autoFocus
                    placeholder="Search t-shirts, cargos, jackets..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-lg border border-neutral-200 bg-white py-2.5 pl-10 pr-10 text-xs font-semibold text-black placeholder:text-neutral-400 focus:border-black focus:outline-none transition shadow-xs"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-3 text-neutral-400 hover:text-black cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </form>
              </div>

              {/* Quick Popular Searches / Trending Drops (Bonkers Corner Style) */}
              <div className="p-5 flex-1 overflow-y-auto space-y-6">
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-neutral-400 mb-3">
                    Popular Searches
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      "Oversized Printed",
                      "Acid Wash",
                      "Heavyweight (240+ GSM)",
                      "Street Cargos",
                      "Baggy Denim",
                      "Anime Back-Prints",
                      "Vintage Drops",
                      "Polo Tees",
                    ].map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => {
                          setSearchQuery(term);
                          navigate(`/products?search=${encodeURIComponent(term)}`);
                          setSearchOpen(false);
                        }}
                        className="rounded-full border border-neutral-200 bg-neutral-50 hover:bg-black hover:text-white hover:border-black px-3.5 py-1.5 text-xs font-semibold text-neutral-700 transition cursor-pointer"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-neutral-400 mb-3">
                    Curated Categories
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      { name: "Topwear", link: "/products?category=oversized-printed" },
                      { name: "Bottomwear", link: "/products?search=cargo" },
                      { name: "New Arrivals", link: "/products?isNewArrival=true" },
                      { name: "Best Sellers", link: "/products?isBestSeller=true" },
                      { name: "Acid Wash Series", link: "/products?category=sleeveless-acid-wash" },
                      { name: "All Products", link: "/products" },
                    ].map((cat) => (
                      <Link
                        key={cat.name}
                        to={cat.link}
                        onClick={() => setSearchOpen(false)}
                        className="flex items-center justify-between p-3 rounded-lg border border-neutral-100 bg-neutral-50/80 hover:bg-black hover:text-white transition group"
                      >
                        <span className="text-xs font-bold">{cat.name}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-neutral-400 group-hover:text-white group-hover:translate-x-0.5 transition" />
                      </Link>
                    ))}
                  </div>
                </div>
              </div>

              {/* Search Drawer Footer CTA */}
              <div className="p-4 border-t border-neutral-100 bg-neutral-50">
                <button
                  type="button"
                  onClick={(e) => {
                    handleSearch(e);
                    setSearchOpen(false);
                  }}
                  className="w-full rounded-lg bg-black py-2.5 text-xs font-black uppercase tracking-wider text-white hover:bg-neutral-800 transition cursor-pointer shadow-sm"
                >
                  View All Search Results
                </button>
                {/* Social Media Links (Matching User Design) */}
                <div className="pt-2">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-400 mb-2.5">
                    Connect With Us
                  </p>
                  <div className="flex items-center gap-3">
                    <a
                      href="https://facebook.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Facebook"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1877f2] text-white shadow-xs transition hover:scale-110 active:scale-95"
                    >
                      <FacebookIcon className="h-4 w-4" />
                    </a>
                    <a
                      href="https://instagram.com/amayaar.in"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Instagram"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-tr from-[#f09433] via-[#e6683c] to-[#bc1888] text-white shadow-xs transition hover:scale-110 active:scale-95"
                    >
                      <InstagramIcon className="h-4 w-4" />
                    </a>
                    <a
                      href="https://youtube.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="YouTube"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[#ff0000] text-white shadow-xs transition hover:scale-110 active:scale-95"
                    >
                      <YoutubeIcon className="h-4 w-4" />
                    </a>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Sign In & Sign Up Dummy OTP Modal */}
      <AuthPopupModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
      />
    </>
  );
}
