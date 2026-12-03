import React, { useEffect, useState, useRef } from "react";
import { useParams, Link, useNavigate, useLocation } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
  Star,
  Heart,
  ShoppingCart,
  Zap,
  Truck,
  RotateCcw,
  ShieldCheck,
  Check,
  CheckCircle2,
  Loader2,
  Share2,
  MapPin,
  MessageSquare,
  Sparkles,
  Tag,
  ChevronLeft,
  ChevronRight,
  Search,
  User,
  ShoppingBag,
  X,
  Ruler,
  Camera,
  Video,
  Play,
  Trash2,
  Film,
  Image as ImageIcon,
  UploadCloud,
  Maximize2,
  ThumbsUp,
  ThumbsDown,
} from "lucide-react";
import {
  fetchProductDetails,
  fetchProductReviews,
  submitProductReview,
  clearProductDetails,
} from "../productDetailsSlice";
import { addToCart, openDrawer, closeDrawer, getAvailableStock, removeCoupon } from "../../cart/cartSlice";
import { toggleWishlist } from "../../wishlist/wishlistSlice";
import ProductCard from "../../../components/ProductCard";
import Loader from "../../../components/Loader";
import AuthPopupModal from "../../../components/AuthPopupModal";
import SizeChartModal from "../components/SizeChartModal";
import ProductFullscreenZoomModal from "../components/ProductFullscreenZoomModal";
import api from "../../../lib/axios";
import { uploadMedia } from "../../../lib/uploadMedia";
import toast from "../../../utils/toast";
import UploadProgress from "../../../components/UploadProgress";
import { getMediaUrl } from "../../../utils/mediaUrl";
import {
  CREATOR_PROMO_EVENT,
  isCreatorPromoCode,
  promoLabel,
  promoSavings,
  readCreatorPromo,
  setCreatorPromoActive,
} from "../../creators/creatorPromo";

const PLACEHOLDER_GALLERY = [
  "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=800&q=80",
  "https://images.unsplash.com/photo-1554568218-0f1715e72254?w=800&q=80",
  "https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=800&q=80",
  "https://images.unsplash.com/photo-1503341504253-dff4815485f1?w=800&q=80",
];

export default function ProductDetailsPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();

  const [policySettings, setPolicySettings] = useState(null);
  const [creatorPromo, setCreatorPromo] = useState(null);

  useEffect(() => {
    const read = () => {
      const stored = readCreatorPromo();
      if (stored?.couponCode && stored.targetSlug === slug) {
        setCreatorPromo(stored);
      } else {
        setCreatorPromo(null);
      }
    };
    read();
    window.addEventListener(CREATOR_PROMO_EVENT, read);
    return () => window.removeEventListener(CREATOR_PROMO_EVENT, read);
  }, [slug]);

  useEffect(() => {
    api
      .get("/settings/delivery")
      .then((res) => {
        const data = res.data?.data || res.data;
        if (data) setPolicySettings(data);
      })
      .catch(() => {});
  }, []);

  const { product, related, reviews, reviewStats, loading, error } = useSelector(
    (state) => state.productDetails,
  );
  const { isAuthenticated, user } = useSelector((state) => state.auth);
  const { items: wishlistItems } = useSelector((state) => state.wishlist);
  const { itemCount, coupon: cartCoupon } = useSelector((state) => state.cart);
  const cartCouponCode = cartCoupon?.code;

  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedSize, setSelectedSize] = useState("S");
  const [selectedColor, setSelectedColor] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [isBuyingNow, setIsBuyingNow] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authSuccessCallback, setAuthSuccessCallback] = useState(null);
  const [pincode, setPincode] = useState(() => localStorage.getItem("ay_delivery_pincode") || "");
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeResult, setPincodeResult] = useState(null);
  const [pincodeError, setPincodeError] = useState("");

  const handleCheckPincode = async (e) => {
    if (e) e.preventDefault();
    if (!/^[1-9][0-9]{5}$/.test(pincode.trim())) {
      setPincodeError("Please enter a valid 6-digit Indian PIN code");
      return;
    }
    setPincodeLoading(true);
    setPincodeError("");
    try {
      const res = await api.get(`/shiprocket/serviceability?pincode=${pincode.trim()}`);
      const data = res.data?.data || res.data;
      setPincodeResult(data);
      localStorage.setItem("ay_delivery_pincode", pincode.trim());
    } catch (err) {
      setPincodeError(err.response?.data?.message || "Serviceability check failed. Please try again.");
    } finally {
      setPincodeLoading(false);
    }
  };

  useEffect(() => {
    const savedPin = localStorage.getItem("ay_delivery_pincode");
    if (savedPin && savedPin.length === 6 && !pincodeResult) {
      handleCheckPincode();
    }
  }, []);

  const [activeTab, setActiveTab] = useState("description");

  // Magnifying Zoom state for main product image
  const [zoomPos, setZoomPos] = useState({ x: 50, y: 50 });
  const [isHoveringZoom, setIsHoveringZoom] = useState(false);

  const handleMouseMove = (e) => {
    // If the mouse is directly over navigation buttons or indicator dots, do not zoom
    if (e.target && e.target.closest && e.target.closest('button')) {
      if (isHoveringZoom) setIsHoveringZoom(false);
      return;
    }

    if (!isHoveringZoom) {
      setIsHoveringZoom(true);
    }

    const { left, top, width, height } =
      e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - left) / width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - top) / height) * 100));
    setZoomPos({ x, y });
  };

  // Review & Size Guide form modals
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [sizeModalOpen, setSizeModalOpen] = useState(false);
  const [newRating, setNewRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [newComment, setNewComment] = useState("");
  const [newReviewerName, setNewReviewerName] = useState("");
  const [newReviewerEmail, setNewReviewerEmail] = useState("");
  const [authIntendedAction, setAuthIntendedAction] = useState(null);
  const [reviewImages, setReviewImages] = useState([]);
  const [reviewVideos, setReviewVideos] = useState([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadMediaError, setUploadMediaError] = useState("");
  const [activeMediaModal, setActiveMediaModal] = useState(null);
  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const [reviewSuccessMsg, setReviewSuccessMsg] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [touchStartX, setTouchStartX] = useState(null);
  const [touchStartY, setTouchStartY] = useState(null);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isMobileZoomed, setIsMobileZoomed] = useState(false);
  const [mobileZoomScale, setMobileZoomScale] = useState(1);
  const [mobilePan, setMobilePan] = useState({ x: 0, y: 0 });
  const [isDraggingZoom, setIsDraggingZoom] = useState(false);
  const [isFullscreenZoomOpen, setIsFullscreenZoomOpen] = useState(false);
  const imageContainerRef = useRef(null);
  const lastTapRef = useRef(0);
  const pinchStartDistRef = useRef(null);
  const pinchStartScaleRef = useRef(1);
  const lastTouchRef = useRef({ x: 0, y: 0 });
  const touchStartXRef = useRef(0);
  const touchStartYRef = useRef(0);
  const longPressTimerRef = useRef(null);
  const isLongPressActiveRef = useRef(false);
  const hasMovedRef = useRef(false);

  useEffect(() => {
    return () => {
      clearTimeout(longPressTimerRef.current);
    };
  }, []);

  const [helpfulVotes, setHelpfulVotes] = useState({});

  const handleHelpfulVote = (reviewId, type) => {
    setHelpfulVotes((prev) => {
      const current = prev[reviewId];
      if (current === type) {
        const copy = { ...prev };
        delete copy[reviewId];
        return copy;
      }
      return { ...prev, [reviewId]: type };
    });
  };

  const openReviewModal = () => {
    if (!isAuthenticated) {
      setAuthIntendedAction('review');
      setAuthSuccessCallback(() => (loggedInUser) => {
        const currentUser = loggedInUser || user;
        if (currentUser?.name) setNewReviewerName(currentUser.name);
        if (currentUser?.email) setNewReviewerEmail(currentUser.email);
        setReviewSuccessMsg("");
        setReviewImages([]);
        setReviewVideos([]);
        setUploadMediaError("");
        setReviewModalOpen(true);
      });
      setAuthModalOpen(true);
      return;
    }
    if (user?.name) {
      setNewReviewerName(user.name);
    }
    if (user?.email) {
      setNewReviewerEmail(user.email);
    }
    setReviewSuccessMsg("");
    setReviewImages([]);
    setReviewVideos([]);
    setUploadMediaError("");
    setReviewModalOpen(true);
  };

  const compressImageFile = (file, maxDim = 1400, quality = 0.82) =>
    new Promise((resolve) => {
      if (!file || !file.type.startsWith("image/") || file.type === "image/gif") {
        resolve(file);
        return;
      }
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        let { width, height } = img;
        if (width <= maxDim && height <= maxDim && file.size <= 1.5 * 1024 * 1024) {
          resolve(file);
          return;
        }
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            const baseName = (file.name || "photo").replace(/\.[^.]+$/, "");
            resolve(new File([blob], `${baseName}.jpg`, { type: "image/jpeg" }));
          },
          "image/jpeg",
          quality
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      };
      img.src = objectUrl;
    });

  const handleUploadReviewMedia = async (e, mediaType) => {
    const files = Array.from(e.target.files || []);
    if (e.target) e.target.value = "";
    if (!files.length) return;

    const errors = [];
    const accepted = [];
    let imageSlots = reviewImages.length;
    let videoSlots = reviewVideos.length;
    const pushError = (message) => {
      if (message && !errors.includes(message)) errors.push(message);
    };

    for (const file of files) {
      const name = file.name || "This file";
      const isVid = file.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(name);
      const isImage = file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|avif|heic|heif|bmp)$/i.test(name);
      if (!file.size) {
        pushError(`"${name}" is empty.`);
        continue;
      }
      if (file.size > 50 * 1024 * 1024) {
        pushError(`"${name}" is over the 50MB limit.`);
        continue;
      }
      if (mediaType === "video") {
        if (!isVid) {
          pushError(`"${name}" is not a video. Use MP4, MOV, or WEBM.`);
          continue;
        }
        if (videoSlots >= 2) {
          pushError("A review can include only 2 videos.");
          continue;
        }
        videoSlots += 1;
        accepted.push({ file, isVid: true });
        continue;
      }
      if (!isImage) {
        pushError(`"${name}" is not a photo. Use JPG, PNG, WEBP, or GIF.`);
        continue;
      }
      if (imageSlots >= 5) {
        pushError("A review can include only 5 photos.");
        continue;
      }
      imageSlots += 1;
      accepted.push({ file: await compressImageFile(file), isVid: false });
    }

    if (errors.length) {
      toast.error(errors.length === 1 ? errors[0] : errors.slice(0, 3).join(" "));
      setUploadMediaError(errors[0]);
    } else {
      setUploadMediaError("");
    }
    if (!accepted.length) return;

    setUploadingMedia(true);
    setUploadPercent(0);

    const failed = [];
    let added = 0;
    try {
      for (const item of accepted) {
        const name = item.file.name || (item.isVid ? "This video" : "This photo");
        try {
          const uploadedUrl = await uploadMedia(item.file, {
            fieldName: "file",
            skipErrorToast: true,
            onProgress: setUploadPercent,
          });
          if (!uploadedUrl) {
            failed.push(`"${name}" was sent, but the server did not return a link.`);
            continue;
          }
          if (item.isVid) setReviewVideos((prev) => [...prev, uploadedUrl]);
          else setReviewImages((prev) => [...prev, uploadedUrl]);
          added += 1;
        } catch (err) {
          const serverMessage = err.response?.data?.message;
          if (!err.response) {
            failed.push(`Could not reach the server while uploading "${name}". Check your connection and try again.`);
          } else if (err.response.status === 413 || /too large|file size/i.test(serverMessage || "")) {
            failed.push(`"${name}" is over the 50MB limit.`);
          } else {
            failed.push(serverMessage ? `"${name}": ${serverMessage}` : `Could not upload "${name}".`);
          }
        }
      }
    } finally {
      setUploadingMedia(false);
      setUploadPercent(0);
    }

    if (failed.length) {
      const message = failed.length === 1 ? failed[0] : failed.slice(0, 2).join(" ");
      toast.error(message);
      setUploadMediaError(failed[0]);
    }
    if (added) {
      toast.success(added === 1 ? "1 file added to your review." : `${added} files added to your review.`);
    }
  };

  const handleRemoveImage = (index) => {
    setReviewImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRemoveVideo = (index) => {
    setReviewVideos((prev) => prev.filter((_, i) => i !== index));
  };

  const colorOptions = Array.isArray(product?.colorOptions)
    ? product.colorOptions.filter((c) => c && c.name)
    : [];
  const activeColorObj = colorOptions.find((c) => c.name === selectedColor);
  const activePrice =
    activeColorObj && activeColorObj.price !== undefined && activeColorObj.price !== null && Number(activeColorObj.price) > 0
      ? Number(activeColorObj.price)
      : Number(product?.price || 0);
  const activeDiscount =
    product?.mrp && Number(product.mrp) > activePrice
      ? Math.round(((Number(product.mrp) - activePrice) / Number(product.mrp)) * 100)
      : Number(product?.discount || 0);
  const creatorOffer = promoSavings(activePrice, creatorPromo);
  const creatorDeal = creatorPromo?.active
    ? creatorOffer
    : { ...creatorOffer, applies: false, save: 0, pay: activePrice };
  const shownPrice = creatorDeal.applies ? creatorDeal.pay : activePrice;
  const colorSpecificImages =
    activeColorObj && Array.isArray(activeColorObj.images) && activeColorObj.images.length > 0
      ? activeColorObj.images
      : null;

  const rawImages = (colorSpecificImages || product?.images || [])
    .filter(Boolean)
    .map((img) => getMediaUrl(img));
  const displayImages = rawImages.length > 0 ? rawImages : PLACEHOLDER_GALLERY;
  const safeImageIndex = selectedImage < displayImages.length ? selectedImage : 0;

  const getMaxPan = (currentScale) => {
    if (!imageContainerRef.current || currentScale <= 1) return { maxX: 0, maxY: 0 };
    const rect = imageContainerRef.current.getBoundingClientRect();
    const maxX = (rect.width * (currentScale - 1)) / 2;
    const maxY = (rect.height * (currentScale - 1)) / 2;
    return { maxX, maxY };
  };

  const resetMobileZoom = () => {
    setIsMobileZoomed(false);
    setMobileZoomScale(1);
    setMobilePan({ x: 0, y: 0 });
    setIsDraggingZoom(false);
  };

  const handlePrevImage = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (displayImages.length <= 1) return;
    setIsHoveringZoom(false);
    resetMobileZoom();
    setZoomPos({ x: 50, y: 50 });
    setSelectedImage((prev) =>
      prev <= 0 ? displayImages.length - 1 : prev - 1,
    );
  };

  const handleNextImage = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (displayImages.length <= 1) return;
    setIsHoveringZoom(false);
    resetMobileZoom();
    setZoomPos({ x: 50, y: 50 });
    setSelectedImage((prev) =>
      prev >= displayImages.length - 1 ? 0 : prev + 1,
    );
  };

  const handleTouchStart = (e) => {
    if (!e.touches) return;
    hasMovedRef.current = false;
    isLongPressActiveRef.current = false;
    clearTimeout(longPressTimerRef.current);

    // Two-finger Pinch Zoom (Flipkart style)
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[1].clientX - e.touches[0].clientX,
        e.touches[1].clientY - e.touches[0].clientY
      );
      pinchStartDistRef.current = dist;
      pinchStartScaleRef.current = mobileZoomScale > 1 ? mobileZoomScale : 1;
      setIsDraggingZoom(true);
      return;
    }

    if (e.touches.length === 1) {
      const touch = e.touches[0];
      lastTouchRef.current = { x: touch.clientX, y: touch.clientY };
      touchStartXRef.current = touch.clientX;
      touchStartYRef.current = touch.clientY;
      setTouchStartX(touch.clientX);
      setTouchStartY(touch.clientY);
      setDragOffset(0);

      // Long-press timer (~220ms).
      // When held down, zooms directly on the touched position on phone screen!
      longPressTimerRef.current = setTimeout(() => {
        isLongPressActiveRef.current = true;
        hasMovedRef.current = true;

        if (imageContainerRef.current) {
          const rect = imageContainerRef.current.getBoundingClientRect();
          const W = rect.width;
          const H = rect.height;
          const S = 2.4;
          const relX = touchStartXRef.current - rect.left - W / 2;
          const relY = touchStartYRef.current - rect.top - H / 2;
          const maxX = (W * (S - 1)) / 2;
          const maxY = (H * (S - 1)) / 2;
          const targetX = Math.max(-maxX, Math.min(maxX, -relX * (S - 1)));
          const targetY = Math.max(-maxY, Math.min(maxY, -relY * (S - 1)));

          setMobileZoomScale(S);
          setMobilePan({ x: targetX, y: targetY });
          setIsMobileZoomed(true);
          setIsDraggingZoom(false);
        }

        // Haptic feedback tick on phone if supported
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          try {
            navigator.vibrate(25);
          } catch (_) {}
        }
      }, 220);
    }
  };

  const handleTouchMove = (e) => {
    if (!e.touches) return;

    // 2-Finger Pinch Zooming
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      clearTimeout(longPressTimerRef.current);
      const dist = Math.hypot(
        e.touches[1].clientX - e.touches[0].clientX,
        e.touches[1].clientY - e.touches[0].clientY
      );
      const newScale = Math.max(1, Math.min(4, pinchStartScaleRef.current * (dist / pinchStartDistRef.current)));
      const { maxX, maxY } = getMaxPan(newScale);
      setMobileZoomScale(newScale);
      setMobilePan((p) => ({
        x: Math.max(-maxX, Math.min(maxX, p.x)),
        y: Math.max(-maxY, Math.min(maxY, p.y)),
      }));
      if (!isMobileZoomed && newScale > 1.05) {
        setIsMobileZoomed(true);
      }
      hasMovedRef.current = true;
      if (e.cancelable) e.preventDefault();
      return;
    }

    // 1-Finger Gesture
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const deltaX = touch.clientX - lastTouchRef.current.x;
      const deltaY = touch.clientY - lastTouchRef.current.y;
      lastTouchRef.current = { x: touch.clientX, y: touch.clientY };

      const totalDist = Math.hypot(
        touch.clientX - touchStartXRef.current,
        touch.clientY - touchStartYRef.current
      );

      // If moved noticeably before long-press fires, cancel timer so normal swipe occurs
      if (!isLongPressActiveRef.current && totalDist > 8) {
        clearTimeout(longPressTimerRef.current);
      }

      // If long-press zoom is active, smoothly slide / pan image with finger
      if (isLongPressActiveRef.current || isMobileZoomed) {
        hasMovedRef.current = true;
        setIsDraggingZoom(true);
        const { maxX, maxY } = getMaxPan(mobileZoomScale || 2.4);
        setMobilePan((prev) => ({
          x: Math.max(-maxX, Math.min(maxX, prev.x + deltaX)),
          y: Math.max(-maxY, Math.min(maxY, prev.y + deltaY)),
        }));
        if (e.cancelable) e.preventDefault();
        return;
      }

      // Carousel horizontal swipe when not zoomed
      if (touchStartX === null || displayImages.length <= 1) return;
      const diffX = touch.clientX - touchStartX;
      const diffY = touch.clientY - (touchStartY || touch.clientY);

      if (Math.abs(diffX) > Math.abs(diffY)) {
        if (Math.abs(diffX) > 6) {
          hasMovedRef.current = true;
        }
        setDragOffset(diffX);
        if (e.cancelable && Math.abs(diffX) > 8) {
          e.preventDefault();
        }
      }
    }
  };

  const handleTouchEnd = (e) => {
    clearTimeout(longPressTimerRef.current);
    setIsDraggingZoom(false);
    pinchStartDistRef.current = null;

    // When lifting finger, smoothly return image from zoom back to normal
    if (isLongPressActiveRef.current || isMobileZoomed) {
      resetMobileZoom();
      isLongPressActiveRef.current = false;
      hasMovedRef.current = true; // prevents firing click/fullscreen right after release
      setDragOffset(0);
      setTouchStartX(null);
      setTouchStartY(null);
      return;
    }

    setIsDragging(false);
    if (touchStartX !== null && displayImages.length > 1) {
      const SWIPE_THRESHOLD = 45;
      if (dragOffset < -SWIPE_THRESHOLD) {
        handleNextImage();
      } else if (dragOffset > SWIPE_THRESHOLD) {
        handlePrevImage();
      }
    }
    setDragOffset(0);
    setTouchStartX(null);
    setTouchStartY(null);
  };

  const handleImageClick = (e) => {
    // If clicking on arrows, dots, or buttons, ignore
    if (e.target && e.target.closest && e.target.closest('button')) return;

    // If user just dragged/slid fingers or finished long-press, do not open modal
    if (hasMovedRef.current) {
      hasMovedRef.current = false;
      return;
    }

    // Toggle zoom off if already zoomed
    if (isMobileZoomed) {
      resetMobileZoom();
      return;
    }

    // Quick tap opens fullscreen zoom gallery modal
    setIsFullscreenZoomOpen(true);
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (displayImages.length <= 1) return;
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (e.key === 'ArrowLeft') {
        handlePrevImage();
      } else if (e.key === 'ArrowRight') {
        handleNextImage();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [displayImages.length]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    dispatch(clearProductDetails());
    dispatch(fetchProductDetails(slug));
  }, [dispatch, slug]);

  useEffect(() => {
    if (product?._id) {
      dispatch(fetchProductReviews(product._id));
      if (product.colorOptions?.length > 0 && product.colorOptions[0]?.name) {
        setSelectedColor(product.colorOptions[0].name);
      } else if (product.variants?.length > 0 && product.variants[0].color) {
        setSelectedColor(product.variants[0].color);
      } else {
        setSelectedColor("");
      }
      if (product.variants?.length > 0 && product.variants[0].size) {
        setSelectedSize(product.variants[0].size);
      }
      setSelectedImage(0);
    }
  }, [dispatch, product?._id]);

  if (loading) {
    return <Loader size="lg" label="Loading fit details..." minHeight="min-h-[70vh]" />;
  }

  if (!product) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center bg-neutral-50/50 py-16 px-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-neutral-200/80 p-8 text-center shadow-xs">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-neutral-100 text-neutral-400 mb-4">
            <ShoppingBag className="h-8 w-8 stroke-[1.5]" />
          </div>
          <h2 className="text-xl font-black uppercase tracking-tight text-black">Fit Not Found</h2>
          <p className="text-xs text-neutral-500 font-medium mt-1.5 mb-6 leading-relaxed">
            {error || "The product you're looking for doesn't exist, is temporarily unavailable, or has been discontinued."}
          </p>
          <Link
            to="/products"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-black px-6 py-3.5 text-xs font-black uppercase tracking-wider text-white hover:bg-neutral-800 transition shadow-sm w-full cursor-pointer"
          >
            Explore All Fits &rarr;
          </Link>
        </div>
      </div>
    );
  }

  const isWishlisted = wishlistItems.some(
    (item) =>
      (item._id || item) === product._id ||
      (item.slug && item.slug === product.slug),
  );

  const availableSizes =
    product.variants?.length > 0 && product.variants.some((v) => v.size)
      ? Array.from(new Set(product.variants.map((v) => v.size).filter(Boolean)))
      : ["S", "M", "L", "XL"];

  const currentSizeToUse = selectedSize || availableSizes[0] || "M";
  const selectedSizeStock = getAvailableStock(product, { size: currentSizeToUse, color: selectedColor });
  const isOutOfStock = selectedSizeStock <= 0;

  const handleAddToCart = async () => {
    const sizeToUse = currentSizeToUse;
    if (selectedSizeStock <= 0) return;
    setIsAddingToCart(true);
    try {
      await dispatch(
        addToCart({
          productId: product._id,
          product,
          quantity: Math.min(quantity, selectedSizeStock),
          variant: { size: sizeToUse, color: selectedColor },
        }),
      );
      setAdded(true);
      setTimeout(() => setAdded(false), 3000);
      dispatch(openDrawer());
    } finally {
      setIsAddingToCart(false);
    }
  };

  const handleBuyNow = async () => {
    const sizeToUse = currentSizeToUse;
    if (selectedSizeStock <= 0) return;
    setIsBuyingNow(true);
    try {
      await dispatch(
        addToCart({
          productId: product._id,
          product,
          quantity: Math.min(quantity, selectedSizeStock),
          variant: { size: sizeToUse, color: selectedColor },
        }),
      );
      dispatch(closeDrawer());
      if (!isAuthenticated) {
        setAuthSuccessCallback(() => () => navigate('/checkout'));
        setAuthModalOpen(true);
      } else {
        navigate('/checkout');
      }
    } finally {
      setIsBuyingNow(false);
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    const targetProductId = product?._id || product?.id;
    if (!targetProductId) {
      toast.error("Unable to submit review: product is missing.");
      return;
    }

    setSubmittingReview(true);
    try {
      await dispatch(
        submitProductReview({
          productId: targetProductId,
          rating: newRating,
          comment: newComment.trim(),
          userName: newReviewerName || user?.name || "Verified Customer",
          userEmail: newReviewerEmail || user?.email || "",
          images: reviewImages,
          videos: reviewVideos,
        })
      ).unwrap();

      setReviewSuccessMsg("Thank you! Your review has been posted successfully.");
      dispatch(fetchProductReviews(targetProductId));
      if (slug) dispatch(fetchProductDetails(slug));
      setTimeout(() => {
        setReviewModalOpen(false);
        setReviewSuccessMsg("");
        setNewComment("");
        setReviewImages([]);
        setReviewVideos([]);
      }, 1400);
    } catch (err) {
      toast.error(typeof err === "string" ? err : err?.message || "Failed to submit review");
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="min-h-screen bg-white py-1 sm:py-2 text-neutral-900 font-sans">
      <div className="mx-auto w-full max-w-[1720px] px-2 sm:px-4 lg:px-6">
        {/* Breadcrumb Navigation */}
        <nav className="mb-3 flex items-center gap-2 text-[11px] font-medium text-neutral-400">
          <Link to="/" className="hover:text-black transition">
            Home
          </Link>
          <span>/</span>
          <Link to="/products" className="hover:text-black transition">
            Products
          </Link>
          <span>/</span>
          <span className="text-neutral-800 font-semibold truncate max-w-[260px] sm:max-w-md">
            {product.name}
          </span>
        </nav>

        {/* Product Overview 3-Column Grid (Image Centered & Large, Minimal Padding) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start py-0">
          {/* LEFT COLUMN: Title, Description, Bullet Features, Model Info */}
          <div className="lg:col-span-3 flex flex-col justify-start order-2 lg:order-1 pr-0 lg:pr-2 pt-0 sm:pt-1">
            <h1 className="text-xl sm:text-2xl lg:text-[27px] font-bold tracking-tight text-neutral-900 leading-[1.2]">
              {product.name || "Men's Oversized Puffer Winter Bubble Jacket"}
            </h1>

            {/* Price & MRP Row */}
            <div className="mt-2.5 flex items-baseline gap-2.5 flex-wrap">
              <span className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight">
                ₹{shownPrice.toLocaleString("en-IN")}
              </span>
              {creatorDeal.applies && (
                <span className="text-sm text-neutral-400 line-through font-normal">
                  ₹{activePrice.toLocaleString("en-IN")}
                </span>
              )}
              {!creatorDeal.applies && product.mrp && Number(product.mrp) > activePrice && (
                <span className="text-sm text-neutral-400 line-through font-normal">
                  ₹{Number(product.mrp).toLocaleString("en-IN")}
                </span>
              )}
              {creatorDeal.applies ? (
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-sm">
                  PROMO {creatorDeal.type === "fixed" ? `₹${creatorDeal.value}` : `${creatorDeal.value}%`} OFF
                </span>
              ) : (
                product.mrp && Number(product.mrp) > activePrice && (
                  <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-sm">
                    {activeDiscount}% OFF
                  </span>
                )
              )}
            </div>

            {creatorPromo && (
              <div
                className={`mt-3 flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${
                  creatorPromo.active
                    ? "border-emerald-200 bg-emerald-50"
                    : "border-neutral-200 bg-neutral-50"
                }`}
              >
                <div className="min-w-0">
                  <p
                    className={`text-[11px] font-black uppercase tracking-wider ${
                      creatorPromo.active ? "text-emerald-700" : "text-neutral-500"
                    }`}
                  >
                    Creator promo code
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-neutral-900">
                    {creatorPromo.active
                      ? creatorDeal.applies
                        ? `Applied · You save ₹${creatorDeal.save.toLocaleString("en-IN")}`
                        : creatorOffer.minOrder
                          ? `Applied · Unlocks on orders of ₹${Number(creatorOffer.minOrder).toLocaleString("en-IN")}+`
                          : "Applied"
                      : creatorOffer.applies
                        ? `${promoLabel(creatorPromo)} · tap Apply to use it`
                        : creatorOffer.minOrder
                          ? `Unlocks on orders of ₹${Number(creatorOffer.minOrder).toLocaleString("en-IN")}+`
                          : promoLabel(creatorPromo)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextActive = !creatorPromo.active;
                    setCreatorPromoActive(nextActive);
                    if (!nextActive && isCreatorPromoCode(cartCouponCode)) {
                      dispatch(removeCoupon());
                    }
                  }}
                  className={`shrink-0 rounded-lg px-3 py-2 text-[11px] font-black uppercase tracking-wider ${
                    creatorPromo.active
                      ? "text-rose-600 hover:underline"
                      : "bg-black text-white hover:bg-neutral-800"
                  }`}
                >
                  {creatorPromo.active ? "Remove" : "Apply"}
                </button>
              </div>
            )}

            {/* Rating Stars & Customer Review Count (Flipkart Style) */}
            <div className="mt-2 flex items-center gap-2.5 flex-wrap">
              <div className="inline-flex items-center gap-1 bg-[#388e3c] text-white px-2 py-0.5 rounded text-xs font-bold shadow-2xs">
                <span>
                  {reviewStats?.total > 0
                    ? reviewStats.average.toFixed(1)
                    : reviews?.length > 0
                    ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
                    : (product?.rating > 0 && (reviewStats?.total > 0 || reviews?.length > 0)
                      ? Number(product.rating).toFixed(1)
                      : "0.0")}
                </span>
                <Star className="h-3 w-3 fill-white text-white" />
              </div>
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById("customer-reviews-section");
                  if (el) {
                    el.scrollIntoView({ behavior: "smooth" });
                  } else {
                    setActiveTab("reviews");
                    const tabsEl = document.getElementById("product-tabs-section");
                    if (tabsEl) tabsEl.scrollIntoView({ behavior: "smooth" });
                  }
                }}
                className="text-xs text-neutral-600 hover:text-black font-semibold hover:underline cursor-pointer"
              >
                {reviewStats?.total || reviews?.length || 0} Ratings & {reviewStats?.total || reviews?.length || 0} Reviews
              </button>
              <span className="text-neutral-300">•</span>
              <button
                type="button"
                onClick={openReviewModal}
                className="text-xs font-bold text-[#2874f0] hover:underline cursor-pointer flex items-center gap-1"
              >
                Rate Product
              </button>
            </div>

            <p className="mt-3 text-xs sm:text-[13px] text-neutral-600 leading-[1.55] font-normal whitespace-pre-line">
              {product.description ||
                "Ultra-warm insulated winter puffer jacket with high stand collar, detachable hood, thermal fleece lining, and water-repellent shell."}
            </p>
          </div>

          {/* CENTER COLUMN: Large Focused Product Image with Smooth Sliding Carousel & Touch-Slide Zoom */}
          <div className="lg:col-span-6 flex flex-col items-center justify-start order-1 lg:order-2 pt-0">
            <div
              ref={imageContainerRef}
              className={`relative aspect-[3/4] sm:aspect-[4/5] w-full max-w-[620px] overflow-hidden rounded-md bg-neutral-100 flex items-center justify-center shadow-xs group select-none ${
                isMobileZoomed ? "cursor-grab active:cursor-grabbing touch-none" : "cursor-crosshair touch-pan-y"
              }`}
              onClick={handleImageClick}
              onMouseEnter={() => setIsHoveringZoom(true)}
              onMouseLeave={() => {
                setIsHoveringZoom(false);
                setIsMobileZoomed(false);
              }}
              onMouseMove={handleMouseMove}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              onTouchCancel={handleTouchEnd}
            >
              {/* Sliding Carousel Track with Real-time Gesture Support */}
              <div
                className="flex h-full w-full select-none will-change-transform"
                style={{
                  transform: `translateX(calc(-${safeImageIndex * 100}% + ${dragOffset}px))`,
                  transition: isDragging ? "none" : "transform 320ms cubic-bezier(0.25, 1, 0.5, 1)",
                }}
              >
                {displayImages.map((img, idx) => {
                  const isActive = safeImageIndex === idx;
                  const isZooming = isActive && (isHoveringZoom || isMobileZoomed);
                  return (
                    <div
                      key={idx}
                      className="h-full w-full shrink-0 relative overflow-hidden flex items-center justify-center bg-neutral-100"
                    >
                      <img
                        src={img}
                        alt={product.name || `Product View ${idx + 1}`}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src =
                            "https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?w=1200&q=85";
                        }}
                        style={
                          isMobileZoomed && isActive
                            ? {
                                transform: `translate3d(${mobilePan.x}px, ${mobilePan.y}px, 0px) scale(${mobileZoomScale})`,
                                transformOrigin: "center center",
                                transition: isDraggingZoom
                                  ? "none"
                                  : "transform 250ms cubic-bezier(0.25, 1, 0.5, 1)",
                              }
                            : isHoveringZoom && isActive
                            ? {
                                transformOrigin: `${zoomPos.x}% ${zoomPos.y}%`,
                                transform: "scale(1.6)",
                                transition: "transform-origin 80ms ease-out, transform 200ms ease-out",
                              }
                            : {
                                transform: "translate3d(0px, 0px, 0px) scale(1)",
                                transformOrigin: "center center",
                                transition: "transform 250ms ease-out",
                              }
                        }
                        className="h-full w-full object-cover object-top select-none pointer-events-none will-change-transform"
                      />
                    </div>
                  );
                })}
              </div>

              {/* Left Arrow Button (Always clickable when multiple images exist) */}
              {displayImages.length > 1 && !isMobileZoomed && (
                <button
                  type="button"
                  onClick={handlePrevImage}
                  onMouseEnter={(e) => {
                    e.stopPropagation();
                    setIsHoveringZoom(false);
                  }}
                  onMouseLeave={(e) => {
                    e.stopPropagation();
                    setIsHoveringZoom(true);
                  }}
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-30 flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white/95 hover:bg-black hover:scale-110 active:scale-95 transition-all duration-150 cursor-pointer backdrop-blur-md shadow-md focus:outline-none"
                  aria-label="Previous image"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}

              {/* Right Arrow Button (Always clickable when multiple images exist) */}
              {displayImages.length > 1 && !isMobileZoomed && (
                <button
                  type="button"
                  onClick={handleNextImage}
                  onMouseEnter={(e) => {
                    e.stopPropagation();
                    setIsHoveringZoom(false);
                  }}
                  onMouseLeave={(e) => {
                    e.stopPropagation();
                    setIsHoveringZoom(true);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-30 flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white/95 hover:bg-black hover:scale-110 active:scale-95 transition-all duration-150 cursor-pointer backdrop-blur-md shadow-md focus:outline-none"
                  aria-label="Next image"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}

              {/* Slide Dots Indicator */}
              {displayImages.length > 1 && !isHoveringZoom && !isMobileZoomed && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 bg-black/40 backdrop-blur-xs px-2.5 py-1 rounded-full pointer-events-auto">
                  {displayImages.map((_, dotIdx) => (
                    <button
                      key={dotIdx}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        resetMobileZoom();
                        setSelectedImage(dotIdx);
                      }}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        safeImageIndex === dotIdx
                          ? "w-4 bg-white"
                          : "w-1.5 bg-white/50 hover:bg-white/80"
                      }`}
                      aria-label={`Go to slide ${dotIdx + 1}`}
                    />
                  ))}
                </div>
              )}

              {/* Discount pill matching user screenshot */}
              {!isHoveringZoom && !isMobileZoomed && activeDiscount > 0 && (
                <span className="absolute top-3 left-3 z-10 rounded-xs bg-black px-2.5 py-1 text-[11px] font-bold text-white uppercase tracking-wider">
                  {activeDiscount}% OFF
                </span>
              )}

              {/* Zoom pill / Mode banner - Completely clean viewport when zoomed (no top UI) */}
              {isMobileZoomed ? null : isHoveringZoom ? (
                <span className="absolute bottom-3 right-3 z-20 bg-black/80 backdrop-blur-xs text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm pointer-events-none">
                  1.6x Zoom
                </span>
              ) : (
                <div className="absolute bottom-3 inset-x-3 z-10 flex items-center justify-between pointer-events-none">
                  <span className="bg-black/60 backdrop-blur-xs text-white/95 text-[10px] font-medium px-2.5 py-1 rounded-full flex items-center gap-1 shadow-xs">
                    <Search className="h-3 w-3 text-amber-400" /> Hold & slide to zoom
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsFullscreenZoomOpen(true);
                    }}
                    className="pointer-events-auto bg-black/60 backdrop-blur-xs hover:bg-black text-white p-1.5 rounded-full shadow-xs transition cursor-pointer"
                    title="Open Fullscreen Gallery"
                    aria-label="Open Fullscreen Gallery"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Small Subtle Thumbnail Preview Row */}
            {displayImages.length > 1 && (
              <div className="mt-3 flex items-center justify-center gap-2 overflow-x-auto max-w-full pb-1">
                {displayImages.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      resetMobileZoom();
                      setSelectedImage(idx);
                    }}
                    className={`h-14 w-11 sm:h-16 sm:w-13 overflow-hidden rounded-sm border transition cursor-pointer ${
                      safeImageIndex === idx
                        ? "border-neutral-900 ring-1 ring-neutral-900 opacity-100"
                        : "border-neutral-200 opacity-60 hover:opacity-100"
                    }`}
                  >
                    <img
                      src={img}
                      alt=""
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src =
                          "https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?w=400&q=80";
                      }}
                      className="h-full w-full object-cover object-top"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Color & Size Selectors, ADD TO CART Button, Details Tabs */}
          <div className="lg:col-span-3 flex flex-col justify-start order-3 pl-0 lg:pl-2 space-y-4 pt-0 sm:pt-1">
            {/* Color Selector (Image Swatches like Myntra / Zara) */}
            {colorOptions.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="block text-xs text-neutral-700">
                    <strong className="font-bold text-neutral-950">Selected Color:</strong>{" "}
                    <span className="font-medium text-neutral-600">{selectedColor || colorOptions[0].name}</span>
                  </span>
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  {colorOptions.map((c) => {
                    const isSelected = (selectedColor || colorOptions[0].name) === c.name;
                    const thumbRaw = c.images?.[0] || product?.images?.[0];
                    const thumbUrl = thumbRaw ? getMediaUrl(thumbRaw) : null;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => {
                          setSelectedColor(c.name);
                          setSelectedImage(0);
                        }}
                        title={c.name}
                        aria-label={`Select color ${c.name}`}
                        className={`relative h-16 w-[52px] sm:h-[68px] sm:w-[54px] rounded-xl p-1 border transition-all cursor-pointer overflow-hidden bg-white shrink-0 ${
                          isSelected
                            ? "border-neutral-900 ring-1 ring-neutral-900 shadow-xs"
                            : "border-neutral-200 hover:border-neutral-400"
                        }`}
                      >
                        {thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt={c.name}
                            className="h-full w-full rounded-lg object-cover object-top"
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                          />
                        ) : (
                          <div
                            className="h-full w-full rounded-lg border border-neutral-200"
                            style={{ backgroundColor: c.hex || "#111111" }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Size Selector */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="block text-xs font-medium text-neutral-500">
                  Size
                </span>
                {selectedSizeStock <= 5 && (
                  <span className={`text-[11px] font-bold ${isOutOfStock ? 'text-rose-600' : 'text-amber-600'}`}>
                    {isOutOfStock ? 'Out of Stock' : `Only ${selectedSizeStock} left!`}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {(availableSizes.length > 0 ? availableSizes : ["M", "L", "XL"]).map((sz) => {
                  const szStock = getAvailableStock(product, { size: sz, color: selectedColor });
                  const szDisabled = szStock <= 0;
                  return (
                    <button
                      key={sz}
                      type="button"
                      disabled={szDisabled}
                      onClick={() => setSelectedSize(sz)}
                      className={`h-9 w-10 sm:h-10 sm:w-11 text-xs font-semibold flex items-center justify-center border transition-all cursor-pointer relative ${
                        selectedSize === sz
                          ? "border-neutral-800 bg-white text-neutral-950 font-bold shadow-xs"
                          : szDisabled
                          ? "border-neutral-200 bg-neutral-100 text-neutral-300 cursor-not-allowed line-through"
                          : "border-neutral-200 bg-white text-neutral-600 hover:border-neutral-400"
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ADD TO CART & BUY NOW Buttons (Stacked Vertically, Full Width, Sleek Height) */}
            <div className="pt-1 space-y-2">
              <div className="flex flex-col gap-2 w-full">
                {/* ADD TO CART Button */}
                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={isOutOfStock || isAddingToCart}
                  className="w-full h-10 sm:h-10.5 bg-white hover:bg-neutral-50 text-neutral-900 border border-neutral-300 hover:border-neutral-400 text-xs font-bold uppercase tracking-wider px-4 rounded-sm transition-all duration-200 cursor-pointer shadow-sm flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99] disabled:cursor-not-allowed"
                >
                  {isAddingToCart ? (
                    <>
                      <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-neutral-800 border-t-transparent" />
                      <span>Adding to Bag...</span>
                    </>
                  ) : isOutOfStock ? (
                    <span>OUT OF STOCK</span>
                  ) : added ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600" />
                      <span>Added to Bag</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-4 w-4 text-neutral-800" />
                      <span>ADD TO CART</span>
                    </>
                  )}
                </button>

                {/* BUY NOW Button */}
                <button
                  type="button"
                  onClick={handleBuyNow}
                  disabled={isOutOfStock || isBuyingNow}
                  className="w-full h-10 sm:h-10.5 bg-[#141414] hover:bg-black text-white text-xs font-bold uppercase tracking-wider px-4 rounded-sm transition-all duration-200 cursor-pointer shadow-sm flex items-center justify-center gap-2 border border-neutral-900 hover:border-black disabled:opacity-50 active:scale-[0.99] group disabled:cursor-not-allowed"
                >
                  {isBuyingNow ? (
                    <>
                      <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      <span>Processing Checkout...</span>
                    </>
                  ) : (
                    <>
                      <Zap className="h-3.5 w-3.5 fill-amber-400 text-amber-400 group-hover:scale-110 transition-transform" />
                      <span>BUY NOW — ₹{shownPrice.toLocaleString("en-IN")}</span>
                    </>
                  )}
                </button>
              </div>

              {/* View Cart banner when item added */}
              {added && (
                <div className="p-2.5 rounded-md bg-emerald-50 border border-emerald-200 flex items-center justify-between animate-in fade-in duration-200">
                  <span className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-emerald-600" /> Item added to your bag!
                  </span>
                  <button
                    type="button"
                    onClick={() => dispatch(openDrawer())}
                    className="text-xs font-black uppercase tracking-wider text-black underline hover:text-neutral-700 cursor-pointer"
                  >
                    View Cart &rarr;
                  </button>
                </div>
              )}

              {/* Wishlist toggle & extra details */}
              <div className="mt-3 flex items-center justify-between text-xs text-neutral-500">
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      setAuthSuccessCallback(() => () => dispatch(toggleWishlist(product._id)));
                      setAuthModalOpen(true);
                      return;
                    }
                    dispatch(toggleWishlist(product._id));
                  }}
                  className={`flex items-center gap-1.5 transition cursor-pointer ${
                    isWishlisted ? "text-rose-600 font-bold" : "hover:text-black"
                  }`}
                >
                  <Heart
                    className={`h-3.5 w-3.5 ${isWishlisted ? "fill-rose-600 text-rose-600" : ""}`}
                  />
                  <span>{isWishlisted ? "Saved in Wishlist" : "Add to Wishlist"}</span>
                </button>
                <span className="text-[11px] text-neutral-400">
                  Free shipping & returns
                </span>
              </div>
            </div>

            {/* AVAILABLE OFFERS Strip matching user screenshot */}
            <div className="pt-3.5 border-t border-neutral-200 space-y-2">
              <span className="block text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
                Available Offers
              </span>
              <div className="flex gap-2.5 overflow-x-auto pb-1.5 scrollbar-hide text-xs">
                {[
                  { discount: "₹150 OFF", condition: "Prepaid above ₹1849", code: "LEVEL1FLEX" },
                  { discount: "₹300 OFF", condition: "Prepaid above ₹2699", code: "LEVEL2FLEX" },
                  { discount: "₹550 OFF", condition: "Prepaid above ₹3599", code: "LEVEL3FLEX" },
                  { discount: "₹850 OFF", condition: "Prepaid above ₹4999", code: "LEVEL4FLEX" },
                ].map((offer, idx) => (
                  <div
                    key={idx}
                    className="shrink-0 min-w-[155px] p-2.5 rounded-lg border border-neutral-200 bg-white shadow-2xs text-left"
                  >
                    <p className="font-extrabold text-neutral-900 text-xs">{offer.discount}</p>
                    <p className="text-[10px] text-neutral-500 mt-0.5">{offer.condition}</p>
                    <div className="mt-2 flex items-center justify-between text-[9px]">
                      <span className="font-mono font-bold bg-neutral-100 text-neutral-800 px-1.5 py-0.5 rounded-xs">
                        {offer.code}
                      </span>
                      <span className="text-emerald-600 font-bold flex items-center gap-0.5">
                        <Zap className="h-2.5 w-2.5 fill-emerald-600" /> Auto Applied
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Delivery & Shiprocket Serviceability Checker */}
            <div className="pt-3 border-t border-neutral-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-neutral-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Truck className="h-3.5 w-3.5 text-neutral-700" /> Delivery Options
                </span>
                {pincodeResult?.isServiceable && (
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full flex items-center gap-1 border border-emerald-200">
                    <Check className="h-3 w-3 text-emerald-600" /> Serviceable
                  </span>
                )}
              </div>

              <form onSubmit={handleCheckPincode} className="relative flex items-center">
                <input
                  type="text"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => {
                    setPincode(e.target.value.replace(/\D/g, ''));
                    setPincodeError('');
                  }}
                  placeholder="Enter 6-digit delivery PIN code"
                  className="w-full h-9 rounded-sm border border-neutral-200 pl-3 pr-20 text-xs font-medium text-black placeholder:text-neutral-400 focus:border-black focus:outline-none focus:ring-0"
                />
                <button
                  type="submit"
                  disabled={pincodeLoading || pincode.length !== 6}
                  className="absolute right-1 top-1 bottom-1 px-3 bg-black hover:bg-neutral-800 text-white text-[11px] font-bold uppercase tracking-wider rounded-xs transition disabled:opacity-40 cursor-pointer flex items-center justify-center"
                >
                  {pincodeLoading ? 'Checking…' : 'Check'}
                </button>
              </form>

              {pincodeError && (
                <p className="text-[11px] text-rose-600 font-medium">{pincodeError}</p>
              )}

              {pincodeResult && (
                <div className="rounded-lg bg-neutral-50/80 border border-neutral-200 p-3 space-y-2 text-xs animate-in fade-in">
                  <div className="flex items-center justify-between font-semibold text-neutral-900">
                    <span className="flex items-center gap-1.5 text-emerald-700">
                      <Truck className="h-4 w-4 text-emerald-600" />
                      <span>Expected by <strong>{pincodeResult.estimatedDeliveryDate || '3-4 Days'}</strong></span>
                    </span>
                    <span className="text-[11px] text-neutral-500">
                      {pincodeResult.estimatedDays} Days Delivery
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-neutral-200/60 text-[11px] text-neutral-600 font-medium">
                    <div className="flex items-center gap-1">
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>{pincodeResult.codAvailable ? 'Cash on Delivery Available' : 'Prepaid Orders Only'}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>{policySettings?.freeDeliveryThreshold ? `Free shipping above ₹${policySettings.freeDeliveryThreshold}` : 'Free Standard Shipping'}</span>
                    </div>
                  </div>

                  {pincodeResult.fastestCourier && (
                    <p className="text-[10px] text-neutral-400 font-medium">
                      Fulfilled via Shiprocket Express ({pincodeResult.fastestCourier.name || 'Express Courier'})
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Sizing Chart Bar matching user screenshot */}
            <div className="flex items-center justify-between text-xs text-neutral-600 pt-1">
              <span className="text-[11px] font-medium text-neutral-600">
                {product.modelInfo || "Model is 5'8\" (172 cm), 70 kg, Wearing M Size"}
              </span>
              <button
                type="button"
                onClick={() => setSizeModalOpen(true)}
                className="text-neutral-900 font-bold text-xs flex items-center gap-1.5 hover:underline cursor-pointer"
              >
                <Ruler className="h-3.5 w-3.5 text-neutral-900" />
                <span>Sizing chart</span>
              </button>
            </div>

            {/* TABS: Description | Details | Exchange Policy | Reviews (Bonkers Corner Style) */}
            <div id="product-tabs-section" className="pt-4 border-t border-neutral-200">
              <div className="flex border-b border-neutral-200 justify-between text-xs font-medium text-neutral-500">
                <button
                  type="button"
                  onClick={() => setActiveTab("description")}
                  className={`pb-2 px-2.5 transition cursor-pointer relative ${
                    activeTab === "description" ? "text-black font-bold" : "hover:text-black"
                  }`}
                >
                  Description
                  {activeTab === "description" && (
                    <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-black" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("details")}
                  className={`pb-2 px-2.5 transition cursor-pointer relative ${
                    activeTab === "details" ? "text-black font-bold" : "hover:text-black"
                  }`}
                >
                  Details
                  {activeTab === "details" && (
                    <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-black" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("exchange")}
                  className={`pb-2 px-2.5 transition cursor-pointer relative ${
                    activeTab === "exchange" ? "text-black font-bold" : "hover:text-black"
                  }`}
                >
                  Exchange Policy
                  {activeTab === "exchange" && (
                    <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-black" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("reviews")}
                  className={`pb-2 px-2.5 transition cursor-pointer relative ${
                    activeTab === "reviews" ? "text-black font-bold" : "hover:text-black"
                  }`}
                >
                  Reviews ({reviewStats?.total || reviews?.length || 0})
                  {activeTab === "reviews" && (
                    <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-black" />
                  )}
                </button>
              </div>

              {/* Tab Content Display */}
              <div className="pt-3 text-xs text-neutral-700 leading-relaxed">
                {activeTab === "description" && (
                  <div className="space-y-3 animate-in fade-in duration-200">
                    <p className="leading-relaxed text-neutral-600">
                      {product.description ||
                        "Ultra-warm insulated winter puffer jacket with high stand collar, detachable hood, thermal fleece lining, and water-repellent shell."}
                    </p>

                    {/* Key Features / Highlights */}
                    {((product.keyFeatures && product.keyFeatures.length > 0) || (product.highlights && product.highlights.length > 0)) && (
                      <div className="pt-2 border-t border-neutral-100">
                        <p className="font-bold text-neutral-900 mb-1.5">Key Features:</p>
                        <ul className="space-y-1 text-neutral-600">
                          {(product.keyFeatures?.length ? product.keyFeatures : product.highlights).map((feat, idx) => (
                            <li key={idx} className="flex items-start gap-1.5 text-xs">
                              <span className="text-neutral-900 font-bold">•</span>
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {product.detailedDescription && (
                      <div className="pt-2 border-t border-neutral-100">
                        <p className="font-bold text-neutral-900 mb-0.5">Detailed Description:</p>
                        <p className="text-neutral-600 whitespace-pre-line">{product.detailedDescription}</p>
                      </div>
                    )}

                    <div>
                      <p className="font-bold text-neutral-900 mb-0.5">Whats on Print:</p>
                      <p className="text-neutral-600 whitespace-pre-line">
                        {product.whatsOnPrint ||
                          policySettings?.defaultWhatsOnPrint ||
                          "High-density puff and screen print with reinforced stitching."}
                      </p>
                    </div>

                    <div>
                      <p className="font-bold text-neutral-900 mb-0.5">Styling Tip:</p>
                      <p className="text-neutral-600">
                        {product.stylingTip ||
                          policySettings?.defaultStylingTip ||
                          "Pair with heavy knit beanie and raw black relaxed denim for peak streetwear silhouette."}
                      </p>
                    </div>
                  </div>
                )}

                {activeTab === "details" && (
                  <div className="space-y-2 animate-in fade-in duration-200">
                    <div className="flex justify-between py-1 border-b border-neutral-100">
                      <span className="font-semibold text-neutral-500">Fabric</span>
                      <span className="font-medium text-neutral-900">
                        {product.fabric || policySettings?.defaultFabric || "100% Super Combed Terry Cotton"}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-neutral-100">
                      <span className="font-semibold text-neutral-500">Fabric Weight</span>
                      <span className="font-medium text-neutral-900">
                        {product.gsm || policySettings?.defaultGsm || "380 GSM Heavyweight Fabric"}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-neutral-100">
                      <span className="font-semibold text-neutral-500">Fit</span>
                      <span className="font-medium text-neutral-900">
                        {product.fit || policySettings?.defaultFit || "Oversized Streetwear Fit, Dropped Shoulder"}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-neutral-100">
                      <span className="font-semibold text-neutral-500">Country of Origin</span>
                      <span className="font-medium text-neutral-900">
                        {product.countryOfOrigin || policySettings?.defaultCountryOfOrigin || "India"}
                      </span>
                    </div>
                    <div className="py-1">
                      <span className="font-semibold text-neutral-500 block mb-0.5">Care Instructions</span>
                      <p className="text-neutral-600 text-[11px] leading-normal">
                        {product.washCare ||
                          policySettings?.defaultCare ||
                          "Machine wash cold inside out with similar colors. Do not iron directly on print. Tumble dry low."}
                      </p>
                    </div>
                    {product.specifications?.map((spec, sIdx) => (
                      <div key={sIdx} className="flex justify-between py-1 border-b border-neutral-100">
                        <span className="font-semibold text-neutral-500">{spec.name}</span>
                        <span className="font-medium text-neutral-900">{spec.value}</span>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === "exchange" && (
                  <div className="space-y-2.5 animate-in fade-in duration-200">
                    <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-200 flex items-center justify-between">
                      <span className="font-bold text-neutral-900 flex items-center gap-1 text-[11px]">
                        <RotateCcw className="h-3.5 w-3.5 text-neutral-800" />
                        <span>{product.exchangeDays || policySettings?.exchangeDays || 7} Days Doorstep Exchange & Return</span>
                      </span>
                      <span className="text-[9px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                        {policySettings?.exchangeCharge > 0
                          ? `₹${policySettings.exchangeCharge} Pickup Fee`
                          : "FREE EXCHANGE"}
                      </span>
                    </div>

                    <div>
                      <p className="font-bold text-neutral-900 mb-0.5">Delivery & Shipping Charges:</p>
                      <p className="text-[11px] text-neutral-600">
                        Standard delivery fee is ₹{policySettings?.deliveryCharge ?? 49}.00{" "}
                        {policySettings?.isFreeDeliveryEnabled && (
                          <span className="font-semibold text-emerald-600">
                            (FREE on orders above ₹{policySettings?.freeDeliveryThreshold ?? 500}.00)
                          </span>
                        )}
                        . Estimated arrival in {policySettings?.estimatedDeliveryDays || "2-4 business days"}.
                      </p>
                    </div>

                    <div>
                      <p className="font-bold text-neutral-900 mb-0.5">Exchange Policy:</p>
                      <p className="text-[11px] text-neutral-600">
                        {product.exchangePolicy ||
                          policySettings?.exchangePolicyText ||
                          "Hassle-free 7-day doorstep exchange & return. Items must be in original condition, unworn, unwashed with original brand tags attached."}
                      </p>
                    </div>

                    <div>
                      <p className="font-bold text-neutral-900 mb-0.5">Refunds:</p>
                      <p className="text-[11px] text-neutral-600">
                        {policySettings?.returnPolicyText ||
                          "Easy returns within 7 days of delivery. Refunds are credited to original payment mode or store credit within 24-48 hours after quality check."}
                      </p>
                    </div>
                  </div>
                )}

                {activeTab === "reviews" && (
                  <div className="space-y-4 animate-in fade-in duration-200">
                    {/* Overall Rating & Breakdown */}
                    <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/90 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-2xl font-black text-neutral-950">
                              {reviewStats?.total > 0
                                ? reviewStats.average.toFixed(1)
                                : reviews?.length > 0
                                ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
                                : "0.0"}
                            </span>
                            <span className="text-xs text-neutral-400 font-medium">/ 5.0</span>
                          </div>
                          <div className="flex items-center gap-1 mt-0.5 text-amber-400">
                            {[1, 2, 3, 4, 5].map((s) => {
                              const avg = reviewStats?.total > 0
                                ? reviewStats.average
                                : reviews?.length > 0
                                ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
                                : 0;
                              return (
                                <Star
                                  key={s}
                                  className={`h-3 w-3 ${
                                    s <= Math.round(avg) && avg > 0 ? "fill-amber-400 text-amber-400" : "text-neutral-300"
                                  }`}
                                />
                              );
                            })}
                            <span className="text-[11px] text-neutral-500 font-medium ml-1">
                              ({reviewStats?.total || reviews?.length || 0} reviews)
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={openReviewModal}
                          className="rounded-lg bg-black px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-neutral-800 transition active:scale-95 cursor-pointer shadow-xs"
                        >
                          + Write Review
                        </button>
                      </div>

                      {/* Rating Distribution Bars */}
                      <div className="space-y-1 pt-2 border-t border-neutral-200/70">
                        {[5, 4, 3, 2, 1].map((stars) => {
                          const count = reviewStats?.distribution?.[stars] || 0;
                          const total = reviewStats?.total || reviews?.length || 0;
                          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                          return (
                            <div key={stars} className="flex items-center gap-2 text-[10px]">
                              <span className="w-8 font-semibold text-neutral-600">{stars} ★</span>
                              <div className="flex-1 h-1.5 rounded-full bg-neutral-200 overflow-hidden">
                                <div
                                  className="h-full bg-neutral-900 rounded-full transition-all duration-500"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="w-6 text-right font-mono text-neutral-400 text-[10px]">{pct}%</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Reviews List */}
                    <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                      {reviews && reviews.length > 0 ? (
                        reviews.map((r, i) => (
                          <div
                            key={r._id || i}
                            className="p-3 rounded-xl bg-neutral-50 border border-neutral-200/80 text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-neutral-900">
                                  {r.authorName || r.userName || "Verified Buyer"}
                                </span>
                                {(r.isVerifiedPurchase || r.user) && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1 py-0.2 text-[9px] font-bold text-emerald-700 border border-emerald-200">
                                    <Check className="h-2 w-2" />
                                    <span>Verified</span>
                                  </span>
                                )}
                              </div>
                              <div className="flex text-amber-400">
                                {[...Array(r.rating || 5)].map((_, si) => (
                                  <Star key={si} className="h-3 w-3 fill-amber-400" />
                                ))}
                              </div>
                            </div>

                            <p className="text-neutral-700 text-xs leading-relaxed whitespace-pre-line">
                              {r.comment}
                            </p>

                            {/* Media preview in tab */}
                            {((r.images && r.images.length > 0) || (r.videos && r.videos.length > 0)) && (
                              <div className="flex items-center gap-1.5 pt-1">
                                {r.videos?.map((v, vi) => (
                                  <button
                                    key={`tab-v-${vi}`}
                                    type="button"
                                    onClick={() =>
                                      setActiveMediaModal({
                                        url: getMediaUrl(v),
                                        type: "video",
                                        author: r.authorName || r.userName,
                                      })
                                    }
                                    className="relative h-10 w-10 rounded-md overflow-hidden border border-neutral-300 bg-black cursor-pointer shrink-0"
                                  >
                                    <video
                                      src={getMediaUrl(v)}
                                      className="h-full w-full object-cover opacity-70"
                                    />
                                    <Play className="absolute inset-0 m-auto h-3 w-3 text-white fill-white" />
                                  </button>
                                ))}
                                {r.images?.map((im, imi) => (
                                  <button
                                    key={`tab-im-${imi}`}
                                    type="button"
                                    onClick={() =>
                                      setActiveMediaModal({
                                        url: getMediaUrl(im),
                                        type: "image",
                                        author: r.authorName || r.userName,
                                      })
                                    }
                                    className="relative h-10 w-10 rounded-md overflow-hidden border border-neutral-200 bg-neutral-100 cursor-pointer shrink-0"
                                  >
                                    <img
                                      src={getMediaUrl(im)}
                                      alt=""
                                      className="h-full w-full object-cover"
                                    />
                                  </button>
                                ))}
                              </div>
                            )}

                            <div className="text-[10px] text-neutral-400 pt-0.5">
                              {r.createdAt
                                ? new Date(r.createdAt).toLocaleDateString("en-IN", {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                  })
                                : "Recent"}
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="py-6 text-center space-y-2 border border-dashed border-neutral-200 rounded-xl bg-neutral-50/50">
                          <p className="text-xs text-neutral-500 font-medium">
                            No customer reviews yet.
                          </p>
                          <button
                            type="button"
                            onClick={openReviewModal}
                            className="text-xs font-bold text-black underline underline-offset-2 cursor-pointer hover:opacity-80"
                          >
                            Be the first to write a review!
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>



        {/* You Might Also Like — Related Products Listing Directly Below Details */}
        {(() => {
          const FEATURED_RECOMMENDATIONS = [
            {
              _id: "rec_1",
              name: "Oversized Stylish Graphic T-shirt",
              brand: "AMA YAAR",
              price: 450,
              mrp: 899,
              discount: 50,
              rating: 4.8,
              numReviews: 124,
              images: [
                "/model01.png",
                "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=600&q=80",
              ],
              category: { name: "Men Fashion", slug: "men-fashion" },
              stock: 25,
            },
            {
              _id: "rec_2",
              name: "Sleeveless Acid Wash Casual Vest",
              brand: "URBAN FITS",
              price: 599,
              mrp: 1199,
              discount: 50,
              rating: 4.7,
              numReviews: 86,
              images: [
                "/model04.png",
                "https://images.unsplash.com/photo-1554568218-0f1715e72254?w=600&q=80",
              ],
              category: { name: "Streetwear", slug: "streetwear" },
              stock: 18,
            },
            {
              _id: "rec_3",
              name: "Classic Zipper Polo T-Shirt",
              brand: "RAYMOND",
              price: 899,
              mrp: 1799,
              discount: 50,
              rating: 4.9,
              numReviews: 210,
              images: [
                "/model03.png",
                "https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=600&q=80",
              ],
              category: { name: "Polos", slug: "polos" },
              stock: 30,
            },
            {
              _id: "rec_4",
              name: "Vintage Wash Denim Casual Shirt",
              brand: "LEVIS",
              price: 1299,
              mrp: 2499,
              discount: 48,
              rating: 4.6,
              numReviews: 95,
              images: [
                "/model02.png",
                "https://images.unsplash.com/photo-1503341504253-dff4815485f1?w=600&q=80",
              ],
              category: { name: "Shirts", slug: "shirts" },
              stock: 12,
            },
            {
              _id: "rec_5",
              name: "Vintage Graphic Urban Tee",
              brand: "AMA YAAR",
              price: 499,
              mrp: 999,
              discount: 50,
              rating: 4.8,
              numReviews: 112,
              images: [
                "/model05.jpg",
                "https://images.unsplash.com/photo-1516257984-b1b4d707412e?w=600&q=80",
              ],
              category: { name: "Graphic Tees", slug: "graphic-tees" },
              stock: 20,
            },
            {
              _id: "rec_6",
              name: "Acid Wash Denim Street Jacket",
              brand: "DENIM CO",
              price: 1499,
              mrp: 2999,
              discount: 50,
              rating: 4.9,
              numReviews: 145,
              images: [
                "/boyse.png",
                "https://images.unsplash.com/photo-1622445275576-721325763afe?w=600&q=80",
              ],
              category: { name: "Jackets", slug: "jackets" },
              stock: 15,
            },
            {
              _id: "rec_7",
              name: "Urban Zipper Polo Shirt",
              brand: "ZARA FITS",
              price: 799,
              mrp: 1599,
              discount: 50,
              rating: 4.7,
              numReviews: 78,
              images: [
                "/side.png",
                "https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?w=600&q=80",
              ],
              category: { name: "Polos", slug: "polos" },
              stock: 22,
            },
            {
              _id: "rec_8",
              name: "Streetwear Casual Oversized Tee",
              brand: "AMA YAAR",
              price: 549,
              mrp: 1099,
              discount: 50,
              rating: 4.8,
              numReviews: 160,
              images: [
                "/model07.jpg",
                "https://images.unsplash.com/photo-1618354691373-d851c5c3a990?w=600&q=80",
              ],
              category: { name: "Streetwear", slug: "streetwear" },
              stock: 28,
            },
            {
              _id: "rec_9",
              name: "Tactical Cargo Oversized Sweatshirt",
              brand: "AMA YAAR",
              price: 999,
              mrp: 1999,
              discount: 50,
              rating: 4.9,
              numReviews: 215,
              images: [
                "https://images.unsplash.com/photo-1556905055-8f358a7a47b2?w=600&q=80",
                "/model01.png",
              ],
              category: { name: "Sweatshirts", slug: "sweatshirts" },
              stock: 19,
            },
            {
              _id: "rec_10",
              name: "Minimalist Heavyweight Cotton Hoodie",
              brand: "URBAN FITS",
              price: 1299,
              mrp: 2599,
              discount: 50,
              rating: 4.8,
              numReviews: 184,
              images: [
                "https://images.unsplash.com/photo-1509967419530-da38b4704bc6?w=600&q=80",
                "/model03.png",
              ],
              category: { name: "Hoodies", slug: "hoodies" },
              stock: 24,
            },
            {
              _id: "rec_11",
              name: "Relaxed Fit Street Chino Trousers",
              brand: "ZARA FITS",
              price: 1199,
              mrp: 2399,
              discount: 50,
              rating: 4.7,
              numReviews: 92,
              images: [
                "https://images.unsplash.com/photo-1479064555552-3ef4979f8908?w=600&q=80",
                "/boyse.png",
              ],
              category: { name: "Trousers", slug: "trousers" },
              stock: 16,
            },
            {
              _id: "rec_12",
              name: "Premium Embroidered Street Cap",
              brand: "AMA YAAR",
              price: 399,
              mrp: 799,
              discount: 50,
              rating: 4.9,
              numReviews: 310,
              images: [
                "https://images.unsplash.com/photo-1588850561407-ed78c282e89b?w=600&q=80",
                "/side.png",
              ],
              category: { name: "Accessories", slug: "accessories" },
              stock: 35,
            },
          ];

          const displayRelated =
            related && related.length > 0
              ? related.slice(0, 8)
              : FEATURED_RECOMMENDATIONS.slice(0, 8);

          return (
            <div className="mt-14 pt-8 border-t border-neutral-200">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
                <div>
                  <span className="text-xs font-black uppercase tracking-[0.2em] text-neutral-400 block mb-1">
                    Recommended For You
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-black uppercase">
                    YOU MIGHT ALSO LIKE
                  </h2>
                </div>
                <Link
                  to="/products"
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold text-black uppercase tracking-wider hover:opacity-75 transition"
                >
                  Explore All Products <Share2 className="h-3.5 w-3.5" />
                </Link>
              </div>

              {/* 4 Cards Grid - 2 cols on mobile, 4 on desktop */}
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
                {displayRelated.map((rel) => (
                  <ProductCard key={rel._id} product={rel} />
                ))}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Write Review Modal */}
      {reviewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 sm:p-7 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setReviewModalOpen(false)}
              className="absolute top-5 right-5 text-neutral-400 hover:text-neutral-900 transition p-1"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Modal Header with Product Snippet */}
            <div className="flex items-center gap-3 pb-4 border-b border-neutral-100">
              <div className="h-12 w-12 rounded-lg bg-neutral-100 overflow-hidden shrink-0 border border-neutral-200">
                <img
                  src={displayImages[0]}
                  alt={product?.name || "Product"}
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                  Write a Customer Review
                </span>
                <h3 className="text-sm font-bold text-neutral-900 line-clamp-1">
                  {product?.name || "Product Review"}
                </h3>
              </div>
            </div>

            {/* Success message */}
            {reviewSuccessMsg ? (
              <div className="my-6 rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-center space-y-2 animate-in zoom-in-95">
                <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
                <p className="text-sm font-bold text-emerald-800">{reviewSuccessMsg}</p>
                <p className="text-xs text-emerald-600">Updating product rating...</p>
              </div>
            ) : (
              <form onSubmit={handleReviewSubmit} className="space-y-4 pt-4">
                {/* 1. Rating Stars Picker */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-neutral-800 uppercase tracking-wide">
                      Overall Rating *
                    </label>
                    <span className="text-xs font-semibold text-neutral-500">
                      {(hoverRating || newRating) === 5
                        ? "5 Stars (Excellent!)"
                        : (hoverRating || newRating) === 4
                        ? "4 Stars (Very Good)"
                        : (hoverRating || newRating) === 3
                        ? "3 Stars (Good / Average)"
                        : (hoverRating || newRating) === 2
                        ? "2 Stars (Fair)"
                        : "1 Star (Poor)"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((s) => {
                      const active = s <= (hoverRating || newRating);
                      return (
                        <button
                          type="button"
                          key={s}
                          onMouseEnter={() => setHoverRating(s)}
                          onMouseLeave={() => setHoverRating(0)}
                          onClick={() => setNewRating(s)}
                          className="p-1 hover:scale-125 transition-transform cursor-pointer"
                        >
                          <Star
                            className={`h-7 w-7 transition-colors ${
                              active
                                ? "fill-amber-400 text-amber-400"
                                : "text-neutral-300 hover:text-amber-200"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Reviewer Account Info */}
                <div className="rounded-lg bg-neutral-50 border border-neutral-200/80 px-3.5 py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-6 w-6 rounded-full bg-neutral-900 text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                      {((newReviewerName || user?.name || "C").charAt(0)).toUpperCase()}
                    </div>
                    <span className="text-xs text-neutral-600">
                      Posting review as <strong className="text-neutral-900 font-semibold">{newReviewerName || user?.name || user?.email || "Verified Customer"}</strong>
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200 shrink-0">
                    <Check className="h-2.5 w-2.5" />
                    <span>Verified Buyer</span>
                  </span>
                </div>

                {/* 3. Detailed Review Comment */}
                <div>
                  <label className="text-xs font-bold text-neutral-800 block mb-1">
                    Your Review *
                  </label>
                  <textarea
                    required
                    rows={4}
                    placeholder="Write your honest review here... How is the fabric, fit, and comfort? Would you recommend it?"
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    className="w-full rounded-lg border border-neutral-300 p-3 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-black focus:ring-1 focus:ring-black outline-none leading-relaxed"
                  />
                </div>

                {/* 5. Attach Photos or Videos (Optional - Non-mandatory) */}
                <div className="space-y-2 pt-1 border-t border-neutral-100">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <label className="text-xs font-bold text-neutral-800 flex items-center gap-1.5">
                        <Camera className="h-3.5 w-3.5 text-neutral-700" />
                        <span>Add Photos or Video</span>
                        <span className="text-[10px] font-normal text-neutral-500 bg-neutral-100 px-1.5 py-0.2 rounded">
                          Optional
                        </span>
                      </label>
                      <p className="text-[11px] text-neutral-400 mt-0.5">
                        Share how it looks on you! (Max 5 photos, 2 videos • up to 50MB)
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={uploadingMedia || reviewImages.length >= 5}
                        onClick={() => imageInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-neutral-800 hover:bg-neutral-50 hover:border-neutral-400 transition disabled:opacity-40 cursor-pointer shadow-2xs"
                      >
                        <Camera className="h-3.5 w-3.5 text-indigo-600" />
                        <span>+ Photo ({reviewImages.length}/5)</span>
                      </button>

                      <button
                        type="button"
                        disabled={uploadingMedia || reviewVideos.length >= 2}
                        onClick={() => videoInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-neutral-800 hover:bg-neutral-50 hover:border-neutral-400 transition disabled:opacity-40 cursor-pointer shadow-2xs"
                      >
                        <Video className="h-3.5 w-3.5 text-rose-600" />
                        <span>+ Video ({reviewVideos.length}/2)</span>
                      </button>
                    </div>
                  </div>

                  {/* Hidden file inputs */}
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    onChange={(e) => handleUploadReviewMedia(e, 'image')}
                  />
                  <input
                    ref={videoInputRef}
                    type="file"
                    accept="video/*"
                    className="sr-only"
                    onChange={(e) => handleUploadReviewMedia(e, 'video')}
                  />

                  {/* Uploading indicator */}
                  {uploadingMedia && (
                    <div className="rounded-lg bg-neutral-50 border border-neutral-200 p-2.5">
                      <UploadProgress percent={uploadPercent} label="Uploading" />
                    </div>
                  )}

                  {/* Upload error */}
                  {uploadMediaError && (
                    <p className="text-xs font-semibold text-rose-600 bg-rose-50 p-2 rounded-lg border border-rose-200">
                      {uploadMediaError}
                    </p>
                  )}

                  {/* Previews grid */}
                  {(reviewImages.length > 0 || reviewVideos.length > 0) && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {/* Video Previews */}
                      {reviewVideos.map((vidUrl, idx) => (
                        <div
                          key={`vid-prev-${idx}`}
                          className="relative h-18 w-18 sm:h-20 sm:w-20 rounded-xl overflow-hidden border border-neutral-300 bg-black shadow-xs group"
                        >
                          <video
                            src={getMediaUrl(vidUrl)}
                            className="h-full w-full object-cover opacity-80"
                          />
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-neutral-900 shadow">
                              <Play className="h-3 w-3 fill-current ml-0.5" />
                            </div>
                          </div>
                          <span className="absolute bottom-1 left-1 rounded bg-black/80 px-1 py-0.2 text-[8px] font-bold text-white">
                            VIDEO
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveVideo(idx)}
                            className="absolute top-1 right-1 rounded-full bg-neutral-900/90 text-white p-1 hover:bg-rose-600 transition cursor-pointer shadow"
                            title="Remove video"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}

                      {/* Image Previews */}
                      {reviewImages.map((imgUrl, idx) => (
                        <div
                          key={`img-prev-${idx}`}
                          className="relative h-18 w-18 sm:h-20 sm:w-20 rounded-xl overflow-hidden border border-neutral-200 bg-neutral-100 shadow-xs group"
                        >
                          <img
                            src={getMediaUrl(imgUrl)}
                            alt={`Preview ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(idx)}
                            className="absolute top-1 right-1 rounded-full bg-neutral-900/90 text-white p-1 hover:bg-rose-600 transition cursor-pointer shadow"
                            title="Remove photo"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 6. Buttons */}
                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-neutral-100">
                  <button
                    type="button"
                    onClick={() => setReviewModalOpen(false)}
                    className="rounded-lg px-4 py-2 text-xs font-bold text-neutral-600 hover:bg-neutral-100 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="rounded-lg bg-black px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-neutral-800 transition disabled:opacity-50 flex items-center gap-2 cursor-pointer shadow-sm"
                  >
                    {submittingReview ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Submitting...</span>
                      </>
                    ) : (
                      <span>Submit Review</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Email Login Popup Modal */}
      <AuthPopupModal
        isOpen={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthSuccessCallback(null);
          setAuthIntendedAction(null);
        }}
        onSuccess={(loggedInUser) => {
          setAuthModalOpen(false);
          const currentUser = loggedInUser || user;
          if (authIntendedAction === 'review' || authSuccessCallback) {
            if (currentUser?.name) setNewReviewerName(currentUser.name);
            if (currentUser?.email) setNewReviewerEmail(currentUser.email);
            setReviewSuccessMsg("");
            setReviewImages([]);
            setReviewVideos([]);
            setUploadMediaError("");
            setReviewModalOpen(true);
            setAuthSuccessCallback(null);
            setAuthIntendedAction(null);
          } else {
            navigate('/checkout');
          }
        }}
      />

      {/* Sizing Chart Modal */}
      <SizeChartModal
        isOpen={sizeModalOpen}
        onClose={() => setSizeModalOpen(false)}
        selectedSize={selectedSize}
        product={product}
        onSelectSize={(sz) => setSelectedSize(sz)}
      />

      {/* Fullscreen Flipkart-style Zoom Lightbox Modal */}
      <ProductFullscreenZoomModal
        isOpen={isFullscreenZoomOpen}
        onClose={() => setIsFullscreenZoomOpen(false)}
        images={displayImages}
        initialIndex={safeImageIndex}
        productName={product.name}
      />

      {/* Customer Review Media Lightbox Modal */}
      {activeMediaModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-xs p-4 animate-in fade-in duration-200"
          onClick={() => setActiveMediaModal(null)}
        >
          <div
            className="relative max-w-3xl w-full max-h-[85vh] flex flex-col items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveMediaModal(null)}
              className="absolute -top-10 right-0 text-white/90 hover:text-white transition p-2 cursor-pointer flex items-center gap-1.5 text-xs font-bold bg-neutral-900/80 rounded-full px-3 py-1 border border-white/20"
            >
              <span>Close</span>
              <X className="h-4 w-4" />
            </button>

            {activeMediaModal.type === "video" ? (
              <video
                src={activeMediaModal.url}
                controls
                autoPlay
                className="max-h-[75vh] w-auto max-w-full rounded-2xl shadow-2xl bg-black"
              />
            ) : (
              <img
                src={activeMediaModal.url}
                alt="Customer Review Photo"
                className="max-h-[75vh] w-auto max-w-full rounded-2xl object-contain shadow-2xl bg-black/40"
              />
            )}

            {activeMediaModal.author && (
              <p className="mt-3 text-xs font-medium text-white/90 bg-black/60 px-3 py-1 rounded-full border border-white/10">
                Shared by <strong className="text-white">{activeMediaModal.author}</strong>
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
