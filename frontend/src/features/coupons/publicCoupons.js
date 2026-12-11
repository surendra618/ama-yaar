export function isCreatorCouponCode(code) {
  return /^AY[A-Z]{3,}\d{4,}$/i.test(String(code || '').trim());
}

export function publicCoupons(list) {
  return (Array.isArray(list) ? list : []).filter((coupon) => !isCreatorCouponCode(coupon?.code));
}

export function estimateCouponDiscount(coupon, subtotal = 0) {
  const cleanSubtotal = Math.max(0, Number(subtotal) || 0);
  if (!coupon || cleanSubtotal <= 0) return 0;
  if (coupon.minOrderValue && cleanSubtotal < Number(coupon.minOrderValue)) return 0;
  let discount = 0;
  if (coupon.discountType === 'percentage') {
    discount = (cleanSubtotal * (Number(coupon.discountValue) || 0)) / 100;
    if (Number(coupon.maxDiscount) > 0) {
      discount = Math.min(discount, Number(coupon.maxDiscount));
    }
  } else if (coupon.discountType === 'fixed') {
    discount = Math.min(cleanSubtotal, Number(coupon.discountValue) || 0);
  }
  return Math.max(0, Math.round(discount));
}

export function getCouponChipState(coupon, summary = {}) {
  const code = String(coupon?.code || '').toUpperCase().trim();
  const replacedCode = String(summary?.replacedCouponCode || '').toUpperCase().trim();
  const autoOfferDiscount = Math.max(0, Math.round(Number(summary?.autoOffer?.discountAmount) || 0));
  const subtotal = Math.max(0, Number(summary?.subtotal) || 0);

  if (coupon?.alreadyUsed) {
    return {
      disabled: true,
      badge: 'Used',
      reason: coupon.ineligibleReason || 'Already used',
    };
  }

  if (replacedCode && code === replacedCode) {
    return {
      disabled: true,
      badge: 'Offer Better',
      reason: `${summary?.autoOffer?.title || 'Auto offer'} gives a bigger discount than ${code}`,
    };
  }

  if (autoOfferDiscount > 0) {
    if (coupon?.discountType === 'freeDelivery') {
      return {
        disabled: true,
        badge: 'Offer Better',
        reason: `${summary?.autoOffer?.title || 'Auto offer'} is already giving a bigger discount`,
      };
    }
    const minOrder = Number(coupon?.minOrderValue) || 0;
    if (subtotal >= minOrder) {
      const estimated = estimateCouponDiscount(coupon, subtotal);
      if (estimated < autoOfferDiscount) {
        return {
          disabled: true,
          badge: 'Offer Better',
          reason: `${summary?.autoOffer?.title || 'Auto offer'} (₹${autoOfferDiscount}) saves more than ${code} (₹${estimated})`,
        };
      }
    } else {
      const maxPossible = coupon?.discountType === 'fixed'
        ? (Number(coupon?.discountValue) || 0)
        : (coupon?.discountType === 'percentage' && Number(coupon?.maxDiscount) > 0
          ? Number(coupon.maxDiscount)
          : Infinity);
      if (maxPossible < autoOfferDiscount) {
        return {
          disabled: true,
          badge: 'Offer Better',
          reason: `${summary?.autoOffer?.title || 'Auto offer'} (₹${autoOfferDiscount}) saves more than ${code}`,
        };
      }
    }
  }

  return {
    disabled: false,
    badge: null,
    reason: '',
  };
}

export function applicableCoupons(coupons, summary = {}) {
  const subtotal = Math.max(0, Number(summary?.subtotal) || 0);
  return (Array.isArray(coupons) ? coupons : []).filter((coupon) => {
    const minimum = Math.max(0, Number(coupon?.minOrderValue) || 0);
    return subtotal >= minimum && !getCouponChipState(coupon, summary).disabled;
  });
}
