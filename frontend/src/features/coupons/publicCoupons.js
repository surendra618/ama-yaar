export function isCreatorCouponCode(code) {
  return /^AY[A-Z]{3,}\d{4,}$/i.test(String(code || '').trim());
}

export function publicCoupons(list) {
  return (Array.isArray(list) ? list : []).filter((coupon) => !isCreatorCouponCode(coupon?.code));
}
