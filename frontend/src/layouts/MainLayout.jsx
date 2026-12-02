import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import ScrollToTop from '../components/ScrollToTop';
import TopProgressBar from '../components/TopProgressBar';
import CreatorPromoCelebration from '../components/CreatorPromoCelebration';
import AOS from 'aos';
import 'aos/dist/aos.css';
import ZeptoCartDrawer from '../features/cart/components/ZeptoCartDrawer';
import ZeptoFloatingCartBar from '../features/cart/components/ZeptoFloatingCartBar';
import api from '../lib/axios';
import { readCreatorPromo, saveCreatorPromo } from '../features/creators/creatorPromo';
import { useApplyCreatorPromo } from '../features/cart/useApplyCreatorPromo';

const creatorLandingRequests = new Map();

function loadCreatorLanding({ ref, pathname, href, referrer }) {
  const key = `${ref}|${pathname}`;
  if (creatorLandingRequests.has(key)) return creatorLandingRequests.get(key);

  const job = (async () => {
    const slugMatch = pathname.match(/^\/products\/([^/]+)/);
    const slug = slugMatch ? decodeURIComponent(slugMatch[1]) : '';
    const [trackRes, productRes] = await Promise.all([
      api.post('/creators/track', {
        ref,
        sourceUrl: referrer || '',
        targetUrl: href,
      }, { skipLoader: true, skipErrorToast: true }).catch(() => null),
      slug
        ? api.get(`/products/${encodeURIComponent(slug)}`, { skipLoader: true, skipErrorToast: true }).catch(() => null)
        : Promise.resolve(null),
    ]);

    const data = trackRes?.data?.data;
    if (!data?.couponCode) return null;

    const previous = readCreatorPromo();
    const sameOffer = previous?.couponCode === data.couponCode && previous?.targetSlug === slug;
    const promo = {
      creatorCode: data.creatorCode || ref,
      creatorName: data.creatorName || '',
      couponCode: data.couponCode,
      discountType: data.discountType || 'percentage',
      discountValue: Number(data.discountValue ?? data.discountRate) || 0,
      discountRate: Number(data.discountRate) || 0,
      minOrderValue: Number(data.minOrderValue) || 0,
      targetSlug: slug,
      active: sameOffer ? Boolean(previous.active) : false,
    };
    saveCreatorPromo(promo);

    const productDoc = productRes?.data?.data;
    const product = productDoc
      ? {
          name: productDoc.name,
          price: Number(productDoc.price) || 0,
          image: productDoc.images?.[0] || '',
          slug: productDoc.slug || slug,
        }
      : null;

    return { promo, product };
  })();

  creatorLandingRequests.set(key, job);
  return job;
}

export default function MainLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [promoOffer, setPromoOffer] = useState(null);
  useApplyCreatorPromo();

  // Track creator referral link query parameter (?ref=...) and celebrate the promo.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const refCode = params.get('ref') || params.get('creator');
    if (!refCode) return undefined;

    const cleanRef = refCode.trim().toUpperCase();
    let cancelled = false;
    try {
      localStorage.setItem('ay_creator_ref', cleanRef);
      localStorage.setItem('ay_creator_ref_time', Date.now().toString());
    } catch (_) {}

    loadCreatorLanding({
      ref: cleanRef,
      pathname: location.pathname,
      href: window.location.href,
      referrer: document.referrer || '',
    }).then((offer) => {
      if (!cancelled && offer) setPromoOffer(offer);
    }).catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [location.pathname, location.search]);

  const dismissPromo = () => {
    setPromoOffer(null);
    const params = new URLSearchParams(location.search);
    if (!params.has('ref') && !params.has('creator')) return;
    params.delete('ref');
    params.delete('creator');
    const next = params.toString();
    navigate(`${location.pathname}${next ? `?${next}` : ''}${location.hash || ''}`, { replace: true });
  };

  useEffect(() => {
    AOS.init({
      duration: 700,
      once: true,
      easing: 'ease-out-cubic',
    });
    AOS.refresh();
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <TopProgressBar />
      <ScrollToTop />
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <ZeptoCartDrawer />
      <ZeptoFloatingCartBar />
      {promoOffer && (
        <CreatorPromoCelebration
          promo={promoOffer.promo}
          product={promoOffer.product}
          onClose={dismissPromo}
        />
      )}
    </div>
  );
}

