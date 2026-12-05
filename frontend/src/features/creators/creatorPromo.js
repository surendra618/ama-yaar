export const CREATOR_PROMO_KEY = 'ay_creator_promo';
export const CREATOR_PROMO_EVENT = 'ay-creator-promo';

export function readCreatorPromo() {
  try {
    const stored = JSON.parse(localStorage.getItem(CREATOR_PROMO_KEY) || 'null');
    if (!stored?.couponCode) return null;
    return stored;
  } catch {
    return null;
  }
}

export function saveCreatorPromo(promo) {
  try {
    localStorage.setItem(CREATOR_PROMO_KEY, JSON.stringify(promo));
  } catch (_) {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CREATOR_PROMO_EVENT));
  }
}

export function setCreatorPromoActive(active) {
  const stored = readCreatorPromo();
  if (!stored?.couponCode) return null;
  const next = { ...stored, active: Boolean(active) };
  saveCreatorPromo(next);
  return next;
}

export function isCreatorPromoCode(code) {
  if (!code) return false;
  const stored = readCreatorPromo();
  if (!stored?.couponCode) return false;
  return String(stored.couponCode).toUpperCase() === String(code).trim().toUpperCase();
}

export function promoSavings(price, promo) {
  const amount = Math.max(0, Number(price) || 0);
  if (!promo || amount <= 0) {
    return { save: 0, pay: amount, applies: false };
  }
  const type = promo.discountType || 'percentage';
  const value = Number(promo.discountValue ?? promo.discountRate) || 0;
  const minOrder = Number(promo.minOrderValue) || 0;
  const rawSave = type === 'fixed' ? Math.min(amount, value) : Math.round((amount * value) / 100);
  const applies = rawSave > 0 && (minOrder <= 0 || amount >= minOrder);
  const save = applies ? rawSave : 0;
  return { save, pay: Math.max(0, amount - save), applies, minOrder, value, type };
}

export function promoLabel(promo) {
  if (!promo) return '';
  const type = promo.discountType || 'percentage';
  const value = Number(promo.discountValue ?? promo.discountRate) || 0;
  if (type === 'fixed') return `₹${value.toLocaleString('en-IN')} OFF`;
  return `${value}% OFF`;
}

// Referral link attribution: last click wins, kept for 30 days, cleared after an order.
export const CREATOR_REF_KEY = 'ay_creator_ref';
export const CREATOR_REF_TIME_KEY = 'ay_creator_ref_time';
export const CREATOR_REF_DAYS = 30;

export function saveCreatorRef(code) {
  try {
    localStorage.setItem(CREATOR_REF_KEY, code);
    localStorage.setItem(CREATOR_REF_TIME_KEY, Date.now().toString());
  } catch (_) {}
}

export function clearCreatorRef() {
  try {
    localStorage.removeItem(CREATOR_REF_KEY);
    localStorage.removeItem(CREATOR_REF_TIME_KEY);
  } catch (_) {}
}

export function readCreatorRef() {
  try {
    const code = localStorage.getItem(CREATOR_REF_KEY);
    if (!code) return undefined;
    const savedAt = Number(localStorage.getItem(CREATOR_REF_TIME_KEY));
    const maxAge = CREATOR_REF_DAYS * 24 * 60 * 60 * 1000;
    if (!savedAt || Date.now() - savedAt > maxAge) {
      clearCreatorRef();
      return undefined;
    }
    return code;
  } catch (_) {
    return undefined;
  }
}
