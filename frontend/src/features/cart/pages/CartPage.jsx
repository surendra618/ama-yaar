import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  Trash2,
  Tag,
  ArrowRight,
  ShieldCheck,
  ShoppingBag,
  Check,
  Truck,
  Plus,
  Minus,
} from 'lucide-react';
import { sellingPriceInclTax, chargesTaxAdded } from '../../../utils/gst';
import {
  fetchCart,
  updateCartItem,
  removeCartItem,
  applyCoupon,
  removeCoupon,
  clearCouponError,
  getAvailableStock,
} from '../cartSlice';
import { fetchActiveCoupons } from '../../coupons/couponsSlice';
import Loader from '../../../components/Loader';
import AuthPopupModal from '../../../components/AuthPopupModal';
import { getMediaUrl, getFallbackForName } from '../../../utils/mediaUrl';
import { isCreatorPromoCode, setCreatorPromoActive } from '../../creators/creatorPromo';
import { getCouponChipState } from '../../coupons/publicCoupons';

export default function CartPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const { items = [], summary = {}, coupon, loading, actionLoading, couponError, error: cartError } = useSelector(
    (state) => state.cart || {}
  );
  const { coupons: availableCoupons = [] } = useSelector((state) => state.coupons || {});
  const { isAuthenticated } = useSelector((state) => state.auth || {});

  const [couponInput, setCouponInput] = useState('');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [stockNotice, setStockNotice] = useState(null);

  useEffect(() => {
    if (isAuthenticated) {
      dispatch(fetchCart());
      dispatch(fetchActiveCoupons());
    }
  }, [dispatch, isAuthenticated]);

  const handleApplyCoupon = (e) => {
    e.preventDefault();
    if (couponInput.trim()) {
      dispatch(applyCoupon(couponInput.trim()));
    }
  };

  const handleQuickApply = (code) => {
    setCouponInput(code);
    dispatch(applyCoupon(code));
  };

  /* 1. Unauthenticated State */
  if (!isAuthenticated) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4 py-12 bg-neutral-50/50">
        <div className="rounded-2xl border border-neutral-200/80 bg-white p-10 sm:p-14 text-center max-w-md w-full shadow-sm">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-neutral-100 text-black mb-5 border border-neutral-200/80 shadow-inner">
            <ShoppingBag className="h-9 w-9 stroke-[1.8]" />
          </div>
          <h2 className="text-lg font-black text-black uppercase tracking-wider">YOUR CART IS WAITING</h2>
          <p className="text-xs text-neutral-500 font-medium mt-1.5 mb-7 leading-relaxed">
            Please log in with your email to view your saved items and proceed to checkout.
          </p>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 w-full rounded-lg bg-black px-6 py-3.5 text-xs font-black text-white uppercase tracking-wider hover:bg-neutral-800 transition shadow-md cursor-pointer"
          >
            Sign In with Email <ArrowRight className="h-4 w-4" />
          </button>
        </div>
        <AuthPopupModal
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onSuccess={() => {
            setAuthModalOpen(false);
            dispatch(fetchCart());
          }}
        />
      </div>
    );
  }

  /* 2. Loading Cart State */
  if (loading && items.length === 0) {
    return <Loader size="lg" label="Loading your cart..." minHeight="min-h-[70vh]" />;
  }

  /* 3. Empty Cart State */
  if (items.length === 0 && !loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4 py-12 bg-neutral-50/50">
        <div className="rounded-2xl border border-neutral-200/80 bg-white p-10 sm:p-14 text-center max-w-lg w-full shadow-sm">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-neutral-100 text-black mb-5 border border-neutral-200/80 shadow-inner">
            <ShoppingBag className="h-9 w-9 text-neutral-800 stroke-[1.8]" />
          </div>
          <h2 className="text-xl font-black text-black uppercase tracking-wider">YOUR CART IS EMPTY</h2>
          <p className="text-xs text-neutral-500 font-medium mt-2 mb-8 leading-relaxed max-w-sm mx-auto">
            Looks like you haven't added anything to your cart yet. Explore our latest trending deals and collections!
          </p>
          <Link
            to="/products"
            className="inline-flex items-center gap-2.5 rounded-lg bg-black px-7 py-3.5 text-xs font-black text-white uppercase tracking-wider hover:bg-neutral-800 transition shadow-md hover:shadow-lg active:scale-95"
          >
            <ShoppingBag className="h-4 w-4" /> EXPLORE PRODUCTS <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  /* 3. Cart Content */
  return (
    <div className="min-h-screen bg-neutral-50/50 py-10">
      <div className="mx-auto max-w-[1480px] px-4 sm:px-6 lg:px-12">
        
        {/* Header */}
        <div className="mb-8">
          <span className="text-[11px] font-black uppercase tracking-[0.25em] text-neutral-400 block mb-1">
            Shopping Bag
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-black tracking-tight uppercase">
            MY CART ({items.length})
          </h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Cart Items List */}
          <div className="lg:col-span-8 space-y-4">
            {(stockNotice || cartError) && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs font-bold text-amber-900 flex items-center justify-between shadow-xs">
                <span>{stockNotice || cartError}</span>
                <button
                  onClick={() => setStockNotice(null)}
                  className="text-xs uppercase font-black text-amber-700 hover:text-amber-950 ml-3 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}
            {items.map((item) => (
              <div
                key={item._id}
                className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-xl border border-neutral-200/70 bg-white p-4 sm:p-5 shadow-sm transition hover:border-neutral-300"
              >
                <div className="flex items-center gap-4 flex-1 min-w-0">
                  <Link
                    to={`/products/${item.product?.slug || item.product?._id}`}
                    className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-neutral-100 border border-neutral-200/80"
                  >
                    <img
                      src={getMediaUrl(item.product?.images?.[0] || item.product?.image, item.product?.name)}
                      alt={item.product?.name}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getFallbackForName(item.product?.name);
                      }}
                      className="h-full w-full object-cover"
                    />
                  </Link>

                  <div className="min-w-0 flex-1">
                    {item.product?.brand && (
                      <span className="text-[10px] font-black uppercase tracking-widest text-neutral-400 block">
                        {item.product.brand}
                      </span>
                    )}
                    <Link
                      to={`/products/${item.product?.slug || item.product?._id}`}
                      className="block text-xs sm:text-sm font-extrabold text-black uppercase tracking-wide hover:text-neutral-600 truncate mt-0.5"
                    >
                      {item.product?.name}
                    </Link>

                    {(item.variant?.size || item.variant?.color) && (
                      <div className="flex gap-3 text-[11px] text-neutral-500 font-semibold mt-1">
                        {item.variant.size && <span>Size: <strong className="text-black uppercase">{item.variant.size}</strong></span>}
                        {item.variant.color && <span>Color: <strong className="text-black uppercase">{item.variant.color}</strong></span>}
                      </div>
                    )}

                    <div className="flex items-baseline gap-2 mt-1.5">
                      <span className="text-sm font-black text-black">
                        ₹{item.price?.toLocaleString('en-IN')}
                      </span>
                      {item.product?.mrp && item.product?.mrp > item.price && (
                        <span className="text-xs text-neutral-400 line-through">
                          ₹{item.product?.mrp?.toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Quantity Controls & Delete */}
                <div className="flex items-center justify-between w-full sm:w-auto gap-6 sm:justify-end border-t sm:border-t-0 pt-3 sm:pt-0 border-neutral-100">
                  {(() => {
                    const maxStock = item.maxStock ?? getAvailableStock(item.product, item.variant);
                    const isMaxReached = item.quantity >= maxStock;

                    const handleQty = (delta) => {
                      setStockNotice(null);
                      const newQty = item.quantity + delta;
                      if (newQty <= 0) {
                        dispatch(removeCartItem(item._id));
                        return;
                      }
                      if (delta > 0 && newQty > maxStock) {
                        setStockNotice(`Only ${maxStock} items available in stock for ${item.product?.name || 'this item'}.`);
                        return;
                      }
                      dispatch(updateCartItem({ itemId: item._id, quantity: newQty }))
                        .unwrap()
                        .catch((err) => {
                          setStockNotice(typeof err === 'string' ? err : 'Unable to update quantity');
                        });
                    };

                    return (
                      <div className="flex flex-col items-end gap-1">
                        <div className="flex items-center rounded-lg border border-neutral-200 bg-neutral-50 p-1">
                          <button
                            disabled={actionLoading}
                            onClick={() => handleQty(-1)}
                            className="h-7 w-7 rounded-md bg-white text-xs font-black text-black shadow-2xs hover:bg-neutral-200 flex items-center justify-center disabled:opacity-50 transition"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-8 text-center text-xs font-black text-black">{item.quantity}</span>
                          <button
                            disabled={actionLoading || isMaxReached}
                            onClick={() => handleQty(1)}
                            title={isMaxReached ? `Max stock (${maxStock}) reached` : 'Increase quantity'}
                            className="h-7 w-7 rounded-md bg-white text-xs font-black text-black shadow-2xs hover:bg-neutral-200 flex items-center justify-center disabled:opacity-50 transition cursor-pointer disabled:cursor-not-allowed"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        {isMaxReached && (
                          <span className="text-[10px] font-bold text-amber-600">
                            Max {maxStock} in stock
                          </span>
                        )}
                      </div>
                    );
                  })()}

                  <span className="text-sm font-black text-black min-w-[70px] text-right">
                    ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                  </span>

                  <button
                    onClick={() => dispatch(removeCartItem(item._id))}
                    className="rounded-lg p-2 text-neutral-400 hover:bg-rose-50 hover:text-rose-600 transition"
                    title="Remove item"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}

            {/* Delivery threshold badge */}
            {summary.deliveryCharge === 0 ? (
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-4 flex items-center gap-3 text-xs text-emerald-950 font-bold shadow-xs">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white shrink-0">
                  <Truck className="h-4 w-4" />
                </div>
                <div>
                  <span className="block font-black">Yay! You unlocked FREE Delivery!</span>
                  <span className="text-[11px] font-medium text-emerald-800">Your order qualifies for complimentary express shipping</span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-neutral-200/80 bg-white p-4 space-y-2.5 shadow-xs">
                <div className="flex items-center gap-3 text-xs text-neutral-800 font-bold">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black text-white shrink-0">
                    <Truck className="h-4 w-4" />
                  </div>
                  <span>
                    Add items worth <span className="text-black font-black">₹{Math.max(0, (summary.freeDeliveryThreshold || 500) - summary.subtotal)}</span> more to enjoy <strong className="text-emerald-600 uppercase font-black">FREE Delivery!</strong>
                  </span>
                </div>
                <div className="h-1.5 w-full bg-neutral-100 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-black rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.round((summary.subtotal / (summary.freeDeliveryThreshold || 500)) * 100))}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Summary Column */}
          <div className="lg:col-span-4 space-y-4">
            
            {/* Coupon Box */}
            <div className="rounded-xl border border-neutral-200/60 bg-white p-5 shadow-sm space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-black flex items-center gap-2">
                <Tag className="h-4 w-4 text-black" /> Apply Discount Coupon &amp; Offers
              </h3>

              {summary.autoOffer && (
                <div className="flex items-center justify-between rounded-lg bg-emerald-50/80 p-3 border border-emerald-200/80">
                  <div className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    <div>
                      <span className="text-xs font-black text-emerald-900 uppercase tracking-wide">
                        {summary.autoOffer.title} ({summary.autoOffer.code}) Auto Applied
                      </span>
                      <p className="text-[10px] text-emerald-700 font-medium">
                        {summary.autoOffer.subtitle} &bull; Saved ₹{summary.autoOffer.discountAmount?.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {summary.replacedCouponCode && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-sky-50 border border-sky-200 px-3 py-2 text-[11px] font-medium text-sky-900">
                  <span>
                    <strong>{summary.autoOffer?.title || 'Auto offer'}</strong> gives a bigger discount, so it replaced coupon <strong>{summary.replacedCouponCode}</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={() => dispatch(removeCoupon())}
                    className="shrink-0 text-[10px] font-black uppercase text-sky-700 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              )}

              {!summary.autoOffer && Array.isArray(summary.eligibleCheckoutOffers) && summary.eligibleCheckoutOffers.length > 0 && (
                <div className="rounded-lg bg-emerald-50/70 p-3 border border-emerald-200/70 space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-wider text-emerald-800">
                    Eligible Offers at Checkout
                  </p>
                  {summary.eligibleCheckoutOffers.map((offer) => (
                    <p key={offer._id || offer.code} className="text-[11px] font-semibold text-emerald-900">
                      • <strong>{offer.title}</strong> ({offer.subtitle}) — auto-applies when you pick{' '}
                      <strong>{offer.paymentMode === 'cod' ? 'Cash on Delivery' : 'Prepaid / Online'}</strong>
                    </p>
                  ))}
                </div>
              )}

              {!summary.autoOffer && summary.nextOfferNudge && (
                <div className="rounded-lg bg-amber-50 border border-amber-200/80 px-3 py-2 text-[11px] font-semibold text-amber-900">
                  Add <strong>₹{summary.nextOfferNudge.amountNeeded?.toLocaleString('en-IN')}</strong> more to unlock{' '}
                  <strong>{summary.nextOfferNudge.title}</strong> ({summary.nextOfferNudge.subtitle})
                </div>
              )}

              {coupon ? (
                <div className="flex items-center justify-between rounded-lg bg-emerald-50/80 p-3 border border-emerald-200/80">
                  <div className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600" />
                    <div>
                      <span className="text-xs font-black text-emerald-900 uppercase tracking-wide">
                        {isCreatorPromoCode(coupon.code) ? 'Creator promo code' : coupon.code}
                      </span>
                      <p className="text-[10px] text-emerald-700 font-medium">Coupon applied successfully</p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      if (isCreatorPromoCode(coupon.code)) setCreatorPromoActive(false);
                      dispatch(removeCoupon());
                    }}
                    className="text-xs font-black text-rose-600 uppercase hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <form onSubmit={handleApplyCoupon} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Enter Code (e.g. WELCOME50)"
                    value={couponInput}
                    onChange={(e) => {
                      setCouponInput(e.target.value.toUpperCase());
                      if (couponError) dispatch(clearCouponError());
                    }}
                    className="w-full uppercase rounded-lg border border-neutral-200 px-3.5 py-2.5 text-xs font-bold text-black focus:border-black focus:outline-none focus:ring-1 focus:ring-black/10"
                  />
                  <button
                    type="submit"
                    disabled={!couponInput.trim() || actionLoading}
                    className="shrink-0 rounded-lg bg-black px-4 py-2.5 text-xs font-black text-white uppercase tracking-wider hover:bg-neutral-800 disabled:opacity-40 transition"
                  >
                    Apply
                  </button>
                </form>
              )}

              {couponError && (
                <p className="text-xs text-rose-600 font-bold mt-1">{couponError}</p>
              )}

              {/* Available Coupons list */}
              {!coupon && availableCoupons.length > 0 && (
                <div className="pt-3 border-t border-neutral-100">
                  <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest block mb-2">
                    Available Offers
                  </span>
                  <div className="space-y-2">
                    {availableCoupons.slice(0, 2).map((c) => {
                      const chip = getCouponChipState(c, summary);
                      return (
                        <div
                          key={c._id}
                          onClick={() => {
                            if (!chip.disabled && !actionLoading) handleQuickApply(c.code);
                          }}
                          title={chip.disabled ? chip.reason : undefined}
                          className={`flex items-center justify-between p-2.5 rounded-lg border transition ${
                            chip.disabled
                              ? 'bg-neutral-100 border-neutral-200 opacity-60 cursor-not-allowed'
                              : 'bg-neutral-50 hover:bg-neutral-100 border-neutral-200/60 cursor-pointer'
                          }`}
                        >
                          <div>
                            <span className={`text-xs font-black uppercase tracking-wide ${chip.disabled ? 'text-neutral-400 line-through' : 'text-black'}`}>
                              {c.code}
                            </span>
                            <p className="text-[10px] text-neutral-500 font-medium">
                              {chip.disabled
                                ? chip.reason
                                : c.discountType === 'percentage'
                                ? `${c.discountValue}% OFF${c.maxDiscount > 0 ? ` (Max ₹${c.maxDiscount})` : ''}`
                                : c.discountType === 'freeDelivery'
                                ? 'Free Delivery'
                                : `Flat ₹${c.discountValue} OFF`}
                            </p>
                          </div>
                          <span className={`text-[10px] font-black uppercase tracking-wider shrink-0 ml-2 ${chip.disabled ? 'text-neutral-400' : 'text-black border-b border-black'}`}>
                            {chip.disabled ? chip.badge.toUpperCase() : 'APPLY'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Order Summary */}
            <div className="rounded-xl border border-neutral-200/60 bg-white p-5 shadow-sm">
              <h3 className="text-xs font-black text-black uppercase tracking-wider mb-4 pb-3 border-b border-neutral-100">
                Order Summary
              </h3>

              <div className="space-y-3 text-xs text-neutral-600 font-semibold pb-4 border-b border-neutral-100">
                <div className="flex justify-between">
                  <span>Selling Price (incl. of all taxes)</span>
                  <span className="text-black font-bold">₹{sellingPriceInclTax(summary).toLocaleString('en-IN')}</span>
                </div>

                {summary.couponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-extrabold">
                    <span>
                      Discount on Selling Price
                      {summary.autoOffer?.code
                        ? ` (${summary.autoOffer.code} · Auto Applied)`
                        : coupon?.code
                        ? ` (${coupon.code})`
                        : ''}
                    </span>
                    <span>-₹{summary.couponDiscount?.toLocaleString('en-IN')}</span>
                  </div>
                )}

                <div className="flex justify-between">
                  <span>Delivery Charges</span>
                  <span>
                    {summary.deliveryCharge === 0 ? (
                      <strong className="text-emerald-600 uppercase font-black">FREE</strong>
                    ) : (
                      `₹${summary.deliveryCharge}`
                    )}
                  </span>
                </div>

                {summary.platformFee > 0 && (
                  <div className="flex justify-between">
                    <span>{summary.platformFeeLabel || 'Platform fee'}</span>
                    <span>₹{summary.platformFee?.toLocaleString('en-IN')}</span>
                  </div>
                )}
                {chargesTaxAdded(summary) > 0 && (
                  <div className="flex justify-between">
                    <span>GST on delivery &amp; fees</span>
                    <span>₹{chargesTaxAdded(summary).toLocaleString('en-IN')}</span>
                  </div>
                )}
              </div>

              <div className="flex items-baseline justify-between py-4 text-black">
                <span className="text-xs font-black uppercase tracking-wider">Total Amount</span>
                <span className="text-xl font-black text-black">
                  ₹{summary.total?.toLocaleString('en-IN')}
                </span>
              </div>

              <button
                onClick={() => navigate('/checkout')}
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-black py-4 text-xs font-black uppercase tracking-wider text-white shadow-md hover:bg-neutral-800 transition active:scale-98"
              >
                Proceed to Checkout <ArrowRight className="h-4 w-4" />
              </button>

              <div className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-neutral-400 font-bold uppercase tracking-wider">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>Safe & Secure 256-Bit SSL Checkout</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
