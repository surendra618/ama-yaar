import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  RotateCcw,
  Ruler,
  ShoppingBag,
  Star,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import getMediaUrl from '../../../utils/mediaUrl';
import api from '../../../lib/axios';
import SizeChartPreviewModal from './SizeChartPreviewModal';

const OFFERS = [
  { discount: '₹150 OFF', condition: 'Prepaid above ₹1849', code: 'LEVEL1FLEX' },
  { discount: '₹300 OFF', condition: 'Prepaid above ₹2699', code: 'LEVEL2FLEX' },
  { discount: '₹550 OFF', condition: 'Prepaid above ₹3599', code: 'LEVEL3FLEX' },
  { discount: '₹850 OFF', condition: 'Prepaid above ₹4999', code: 'LEVEL4FLEX' },
];

function stockFor(product, size, color) {
  if (!product) return 0;
  if (size && Array.isArray(product.variants) && product.variants.length > 0) {
    const matched = product.variants.find((variant) => {
      const matchSize = String(variant.size || '').trim().toUpperCase() === String(size || '').trim().toUpperCase();
      const matchColor = !color || String(variant.color || '').trim().toLowerCase() === String(color || '').trim().toLowerCase();
      return matchSize && matchColor;
    });
    if (matched && matched.stock !== undefined) return Math.max(0, Number(matched.stock) || 0);
  }
  return Math.max(0, Number(product.stock) || 0);
}

export default function CustomerProductPreview({ open, product, categoryName, related = [], onClose }) {
  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [activeTab, setActiveTab] = useState('description');
  const [saved, setSaved] = useState(false);
  const [sizeOpen, setSizeOpen] = useState(false);
  const [pincode, setPincode] = useState('');
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeResult, setPincodeResult] = useState(null);
  const [pincodeError, setPincodeError] = useState('');
  const [reviews, setReviews] = useState([]);
  const [reviewStats, setReviewStats] = useState(null);

  const colorOptions = useMemo(
    () => (Array.isArray(product?.colorOptions) ? product.colorOptions.filter((color) => color?.name) : []),
    [product]
  );
  const sizes = useMemo(() => {
    const fromVariants = (product?.variants || []).map((variant) => variant.size).filter(Boolean);
    return fromVariants.length ? [...new Set(fromVariants)] : ['M', 'L', 'XL'];
  }, [product]);

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => {
      if (event.key === 'Escape' && !sizeOpen) onClose?.();
    };
    window.addEventListener('keydown', onKey);
    setSelectedImage(0);
    setSelectedColor(colorOptions[0]?.name || '');
    setSelectedSize(sizes[0] || 'M');
    setActiveTab('description');
    setSaved(false);
    setPincodeResult(null);
    setPincodeError('');
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, product?._id, product?.name]);

  useEffect(() => {
    if (!open || !product?._id) {
      setReviews([]);
      setReviewStats(null);
      return undefined;
    }
    let cancelled = false;
    Promise.all([
      api.get('/reviews', { params: { product: product._id, limit: 8 }, skipLoader: true, skipErrorToast: true }).catch(() => null),
      api.get(`/reviews/stats/${product._id}`, { skipLoader: true, skipErrorToast: true }).catch(() => null),
    ]).then(([reviewsRes, statsRes]) => {
      if (cancelled) return;
      const list = reviewsRes?.data?.data?.reviews || reviewsRes?.data?.reviews || [];
      setReviews(Array.isArray(list) ? list : []);
      setReviewStats(statsRes?.data?.data || null);
    });
    return () => {
      cancelled = true;
    };
  }, [open, product?._id]);

  const activeColor = colorOptions.find((color) => color.name === selectedColor) || colorOptions[0];
  const activePrice = activeColor && Number(activeColor.price) > 0 ? Number(activeColor.price) : Number(product?.price || 0);
  const mrp = Number(product?.mrp || 0);
  const discount = mrp > activePrice ? Math.round(((mrp - activePrice) / mrp) * 100) : Number(product?.discount || 0);
  const colorImages = activeColor?.images?.length ? activeColor.images : null;
  const images = (colorImages || product?.images || []).filter(Boolean).map((image) => getMediaUrl(image));
  const safeIndex = selectedImage < images.length ? selectedImage : 0;
  const selectedSizeStock = stockFor(product, selectedSize, selectedColor);
  const outOfStock = selectedSizeStock <= 0;
  const reviewTotal = reviewStats?.total ?? product?.numReviews ?? reviews.length;
  const reviewAverage = reviewTotal > 0
    ? (reviewStats?.average || product?.rating || 0)
    : 0;
  const suggestions = Array.isArray(related) ? related.slice(0, 4) : [];

  const checkPincode = async (event) => {
    event.preventDefault();
    if (!/^[1-9][0-9]{5}$/.test(pincode.trim())) {
      setPincodeError('Please enter a valid 6-digit Indian PIN code');
      return;
    }
    setPincodeLoading(true);
    setPincodeError('');
    try {
      const res = await api.get(`/shiprocket/serviceability?pincode=${pincode.trim()}`, { skipLoader: true, skipErrorToast: true });
      setPincodeResult(res.data?.data || res.data);
    } catch (err) {
      setPincodeResult(null);
      setPincodeError(err.response?.data?.message || 'Could not check this PIN code');
    } finally {
      setPincodeLoading(false);
    }
  };

  if (!open || !product) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/50 p-3 sm:p-6"
      onClick={onClose}
    >
      <style>{`@keyframes ay-popup-in { 0% { opacity: 0; transform: translateY(12px) scale(0.96); } 100% { opacity: 1; transform: translateY(0) scale(1); } }`}</style>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Full page product preview"
        onClick={(event) => event.stopPropagation()}
        className="flex h-[min(92vh,980px)] w-full max-w-[1440px] flex-col overflow-hidden rounded-2xl bg-white text-neutral-900 shadow-2xl"
        style={{ animation: 'ay-popup-in 280ms cubic-bezier(0.16, 1, 0.3, 1) both' }}
      >
      <div className="flex items-center justify-between gap-3 border-b border-neutral-200 bg-neutral-950 px-4 py-2.5 text-white">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">Customer view</p>
          <p className="truncate text-sm font-semibold">{product.name || 'Untitled product'}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-bold text-black"
        >
          <X className="h-3.5 w-3.5" /> Close
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1720px] px-2 py-3 sm:px-4 lg:px-6">
          <nav className="mb-3 flex items-center gap-2 text-[11px] font-medium text-neutral-400">
            <span>Home</span>
            <span>/</span>
            <span>Products</span>
            <span>/</span>
            <span className="max-w-[260px] truncate font-semibold text-neutral-800 sm:max-w-md">
              {product.name || 'Product'}
            </span>
          </nav>

          <div className="grid grid-cols-1 items-start gap-4 py-0 lg:grid-cols-12 lg:gap-6">
            <div className="order-2 flex flex-col justify-start pr-0 pt-0 sm:pt-1 lg:order-1 lg:col-span-3 lg:pr-2">
              <h1 className="text-xl font-bold leading-[1.2] tracking-tight text-neutral-900 sm:text-2xl lg:text-[27px]">
                {product.name || "Men's Oversized Puffer Winter Bubble Jacket"}
              </h1>
              <div className="mt-2.5 flex flex-wrap items-baseline gap-2.5">
                <span className="text-xl font-black tracking-tight text-neutral-900 sm:text-2xl">
                  ₹{activePrice.toLocaleString('en-IN')}
                </span>
                {mrp > activePrice && (
                  <span className="text-sm font-normal text-neutral-400 line-through">
                    ₹{mrp.toLocaleString('en-IN')}
                  </span>
                )}
                {discount > 0 && (
                  <span className="rounded-sm bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-600">
                    {discount}% OFF
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-1 rounded bg-[#388e3c] px-2 py-0.5 text-xs font-bold text-white">
                  <span>{Number(reviewAverage || 0).toFixed(1)}</span>
                  <Star className="h-3 w-3 fill-white text-white" />
                </div>
                <span className="text-xs font-semibold text-neutral-600">
                  {reviewTotal || 0} Ratings & {reviewTotal || 0} Reviews
                </span>
              </div>
              <p className="mt-3 whitespace-pre-line text-xs font-normal leading-[1.55] text-neutral-600 sm:text-[13px]">
                {product.description || 'Product description will appear here as entered in the form.'}
              </p>
              {categoryName && (
                <p className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">{categoryName}</p>
              )}
            </div>

            <div className="order-1 flex flex-col items-center justify-start pt-0 lg:order-2 lg:col-span-6">
              <div className="relative flex aspect-[3/4] w-full max-w-[620px] items-center justify-center overflow-hidden rounded-md bg-neutral-100 sm:aspect-[4/5]">
                {images[safeIndex] ? (
                  <img src={images[safeIndex]} alt={product.name || 'Product'} className="h-full w-full object-cover object-top" />
                ) : (
                  <span className="text-sm font-medium text-neutral-400">Product image</span>
                )}
                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedImage((index) => (index - 1 + images.length) % images.length)}
                      className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90"
                      aria-label="Previous image"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedImage((index) => (index + 1) % images.length)}
                      className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90"
                      aria-label="Next image"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
              {images.length > 1 && (
                <div className="mt-3 flex max-w-full items-center justify-center gap-2 overflow-x-auto pb-1">
                  {images.map((image, index) => (
                    <button
                      key={`${image}-${index}`}
                      type="button"
                      onClick={() => setSelectedImage(index)}
                      className={`h-14 w-11 overflow-hidden rounded-sm border sm:h-16 sm:w-12 ${
                        safeIndex === index ? 'border-neutral-900 opacity-100 ring-1 ring-neutral-900' : 'border-neutral-200 opacity-60'
                      }`}
                    >
                      <img src={image} alt="" className="h-full w-full object-cover object-top" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="order-3 flex flex-col justify-start space-y-4 pl-0 pt-0 sm:pt-1 lg:col-span-3 lg:pl-2">
              {colorOptions.length > 0 && (
                <div>
                  <span className="mb-2.5 block text-xs text-neutral-700">
                    <strong className="font-bold text-neutral-950">Selected Color:</strong>{' '}
                    <span className="font-medium text-neutral-600">{selectedColor || colorOptions[0].name}</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {colorOptions.map((color) => {
                      const selected = (selectedColor || colorOptions[0].name) === color.name;
                      const thumb = color.images?.[0] || product.images?.[0];
                      return (
                        <button
                          key={color.name}
                          type="button"
                          onClick={() => {
                            setSelectedColor(color.name);
                            setSelectedImage(0);
                          }}
                          className={`relative h-16 w-[52px] shrink-0 overflow-hidden rounded-xl border bg-white p-1 ${
                            selected ? 'border-neutral-900 ring-1 ring-neutral-900' : 'border-neutral-200'
                          }`}
                        >
                          {thumb ? (
                            <img src={getMediaUrl(thumb)} alt={color.name} className="h-full w-full rounded-lg object-cover object-top" />
                          ) : (
                            <div className="h-full w-full rounded-lg" style={{ backgroundColor: color.hex || '#111' }} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="block text-xs font-medium text-neutral-500">Size</span>
                  {selectedSizeStock <= 5 && (
                    <span className={`text-[11px] font-bold ${outOfStock ? 'text-rose-600' : 'text-amber-600'}`}>
                      {outOfStock ? 'Out of Stock' : `Only ${selectedSizeStock} left!`}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {sizes.map((size) => {
                    const sizeStock = stockFor(product, size, selectedColor);
                    const disabled = sizeStock <= 0;
                    return (
                      <button
                        key={size}
                        type="button"
                        disabled={disabled}
                        onClick={() => setSelectedSize(size)}
                        className={`relative flex h-9 w-10 items-center justify-center border text-xs font-semibold sm:h-10 sm:w-11 ${
                          selectedSize === size
                            ? 'border-neutral-800 bg-white font-bold text-neutral-950'
                            : disabled
                              ? 'cursor-not-allowed border-neutral-200 bg-neutral-100 text-neutral-300 line-through'
                              : 'border-neutral-200 bg-white text-neutral-600'
                        }`}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={outOfStock}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-sm border border-neutral-300 bg-white text-xs font-bold uppercase tracking-wider text-neutral-900 disabled:opacity-50"
                >
                  <ShoppingBag className="h-4 w-4" />
                  {outOfStock ? 'Out of stock' : 'Add to cart'}
                </button>
                <button
                  type="button"
                  disabled={outOfStock}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-sm bg-[#141414] text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50"
                >
                  <Zap className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  Buy now — ₹{activePrice.toLocaleString('en-IN')}
                </button>
                <div className="mt-3 flex items-center justify-between text-xs text-neutral-500">
                  <button type="button" onClick={() => setSaved((value) => !value)} className={saved ? 'font-bold text-rose-600' : ''}>
                    <Heart className={`mr-1.5 inline h-3.5 w-3.5 ${saved ? 'fill-rose-600 text-rose-600' : ''}`} />
                    {saved ? 'Saved in Wishlist' : 'Add to Wishlist'}
                  </button>
                  <span className="text-[11px] text-neutral-400">Free shipping & returns</span>
                </div>
              </div>

              <div className="space-y-2 border-t border-neutral-200 pt-3.5">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-neutral-500">Available Offers</span>
                <div className="flex gap-2.5 overflow-x-auto pb-1.5 text-xs">
                  {OFFERS.map((offer) => (
                    <div key={offer.code} className="min-w-[155px] shrink-0 rounded-lg border border-neutral-200 bg-white p-2.5 text-left">
                      <p className="text-xs font-extrabold text-neutral-900">{offer.discount}</p>
                      <p className="mt-0.5 text-[10px] text-neutral-500">{offer.condition}</p>
                      <div className="mt-2 flex items-center justify-between text-[9px]">
                        <span className="bg-neutral-100 px-1.5 py-0.5 font-mono font-bold text-neutral-800">{offer.code}</span>
                        <span className="flex items-center gap-0.5 font-bold text-emerald-600">
                          <Zap className="h-2.5 w-2.5 fill-emerald-600" /> Auto Applied
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2 border-t border-neutral-200 pt-3">
                <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-800">
                  <Truck className="h-3.5 w-3.5" /> Delivery Options
                </span>
                <form onSubmit={checkPincode} className="relative flex items-center">
                  <input
                    value={pincode}
                    onChange={(event) => {
                      setPincode(event.target.value.replace(/\D/g, '').slice(0, 6));
                      setPincodeError('');
                    }}
                    placeholder="Enter 6-digit delivery PIN code"
                    className="h-9 w-full rounded-sm border border-neutral-200 pl-3 pr-20 text-xs font-medium"
                  />
                  <button
                    type="submit"
                    disabled={pincodeLoading || pincode.length !== 6}
                    className="absolute bottom-1 right-1 top-1 rounded-xs bg-black px-3 text-[11px] font-bold uppercase tracking-wider text-white disabled:opacity-40"
                  >
                    {pincodeLoading ? 'Checking…' : 'Check'}
                  </button>
                </form>
                {pincodeError && <p className="text-[11px] font-medium text-rose-600">{pincodeError}</p>}
                {pincodeResult && (
                  <div className="space-y-2 rounded-lg border border-neutral-200 bg-neutral-50/80 p-3 text-xs">
                    <div className="flex items-center justify-between font-semibold">
                      <span className="flex items-center gap-1.5 text-emerald-700">
                        <Truck className="h-4 w-4" />
                        Expected by <strong>{pincodeResult.estimatedDeliveryDate || '3-4 Days'}</strong>
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-neutral-600">
                      {pincodeResult.codAvailable ? 'Cash on Delivery Available' : 'Prepaid Orders Only'}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-1 text-xs text-neutral-600">
                <span className="text-[11px] font-medium">
                  {product.modelInfo || 'Model is 5\'8" (172 cm), 70 kg, Wearing M Size'}
                </span>
                <button type="button" onClick={() => setSizeOpen(true)} className="flex items-center gap-1.5 font-bold text-neutral-900">
                  <Ruler className="h-3.5 w-3.5" /> Sizing chart
                </button>
              </div>

              <div className="border-t border-neutral-200 pt-4">
                <div className="flex justify-between border-b border-neutral-200 text-xs font-medium text-neutral-500">
                  {[
                    ['description', 'Description'],
                    ['details', 'Details'],
                    ['exchange', 'Exchange Policy'],
                    ['reviews', `Reviews (${reviewTotal || 0})`],
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveTab(id)}
                      className={`relative px-2.5 pb-2 ${activeTab === id ? 'font-bold text-black' : ''}`}
                    >
                      {label}
                      {activeTab === id && <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-black" />}
                    </button>
                  ))}
                </div>
                <div className="pt-3 text-xs leading-relaxed text-neutral-700">
                  {activeTab === 'description' && (
                    <div className="space-y-3">
                      <p className="whitespace-pre-line text-neutral-600">{product.description || 'Product description will appear here.'}</p>
                      {product.keyFeatures?.length > 0 && (
                        <div className="border-t border-neutral-100 pt-2">
                          <p className="mb-1.5 font-bold text-neutral-900">Key Features:</p>
                          <ul className="space-y-1">
                            {product.keyFeatures.map((feature, index) => (
                              <li key={index}>• {feature}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {product.detailedDescription && (
                        <div className="border-t border-neutral-100 pt-2">
                          <p className="mb-0.5 font-bold text-neutral-900">Detailed Description:</p>
                          <p className="whitespace-pre-line text-neutral-600">{product.detailedDescription}</p>
                        </div>
                      )}
                      <div>
                        <p className="mb-0.5 font-bold text-neutral-900">Whats on Print:</p>
                        <p className="whitespace-pre-line text-neutral-600">{product.whatsOnPrint || 'High-density puff and screen print with reinforced stitching.'}</p>
                      </div>
                      <div>
                        <p className="mb-0.5 font-bold text-neutral-900">Styling Tip:</p>
                        <p className="text-neutral-600">{product.stylingTip || 'Pair with relaxed denim for a streetwear silhouette.'}</p>
                      </div>
                    </div>
                  )}
                  {activeTab === 'details' && (
                    <div className="space-y-2">
                      {[
                        ['Fabric', product.fabric || '100% Super Combed Terry Cotton'],
                        ['Fabric Weight', product.gsm || '380 GSM Heavyweight Fabric'],
                        ['Fit', product.fit || 'Oversized Streetwear Fit, Dropped Shoulder'],
                        ['Country of Origin', product.countryOfOrigin || 'India'],
                      ].map(([label, value]) => (
                        <div key={label} className="flex justify-between border-b border-neutral-100 py-1">
                          <span className="font-semibold text-neutral-500">{label}</span>
                          <span className="font-medium text-neutral-900">{value}</span>
                        </div>
                      ))}
                      <div className="py-1">
                        <span className="mb-0.5 block font-semibold text-neutral-500">Care Instructions</span>
                        <p className="text-[11px] text-neutral-600">
                          {product.washCare || 'Machine wash cold inside out with similar colors. Do not iron directly on print. Tumble dry low.'}
                        </p>
                      </div>
                    </div>
                  )}
                  {activeTab === 'exchange' && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between rounded-lg border border-neutral-200 bg-neutral-50 p-2.5">
                        <span className="flex items-center gap-1 text-[11px] font-bold text-neutral-900">
                          <RotateCcw className="h-3.5 w-3.5" />
                          {product.exchangeDays || 7} Days Doorstep Exchange & Return
                        </span>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-bold text-emerald-700">FREE EXCHANGE</span>
                      </div>
                      <p className="text-[11px] text-neutral-600">
                        {product.exchangePolicy || 'Hassle-free doorstep exchange and return. Items must be unworn, unwashed, and have the original tags attached.'}
                      </p>
                    </div>
                  )}
                  {activeTab === 'reviews' && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl font-black">{Number(reviewAverage || 0).toFixed(1)}</span>
                        <span className="text-[11px] text-neutral-500">{reviewTotal || 0} approved reviews</span>
                      </div>
                      {reviews.length === 0 && (
                        <p className="text-neutral-500">No approved reviews yet. New reviews from customers show up here.</p>
                      )}
                      {reviews.map((review) => (
                        <div key={review._id} className="space-y-1.5 rounded-xl border border-neutral-200/80 bg-neutral-50 p-3">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-neutral-900">{review.authorName || review.userName || 'Verified Buyer'}</span>
                            <span className="inline-flex text-amber-400">
                              {Array.from({ length: review.rating || 0 }).map((_, index) => (
                                <Star key={index} className="h-3 w-3 fill-amber-400" />
                              ))}
                            </span>
                          </div>
                          <p className="whitespace-pre-line text-neutral-700">{review.comment}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {suggestions.length > 0 && (
            <div className="mt-10">
              <h2 className="mb-4 text-sm font-black uppercase tracking-wider">You might also like</h2>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                {suggestions.map((item) => (
                  <div key={item._id} className="overflow-hidden rounded-md border border-neutral-200 bg-white">
                    <div className="aspect-[3/4] bg-neutral-100">
                      {item.images?.[0] && (
                        <img src={getMediaUrl(item.images[0])} alt={item.name} className="h-full w-full object-cover object-top" />
                      )}
                    </div>
                    <div className="p-2.5">
                      <p className="truncate text-xs font-bold">{item.name}</p>
                      <p className="mt-1 text-sm font-black">₹{Number(item.price || 0).toLocaleString('en-IN')}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <SizeChartPreviewModal isOpen={sizeOpen} onClose={() => setSizeOpen(false)} product={product} />
      </div>
    </div>,
    document.body
  );
}
