import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { applyCoupon } from './cartSlice';
import { CREATOR_PROMO_EVENT, readCreatorPromo } from '../creators/creatorPromo';

export function useApplyCreatorPromo() {
  const dispatch = useDispatch();
  const { isAuthenticated } = useSelector((state) => state.auth || {});
  const { items = [], coupon } = useSelector((state) => state.cart || {});
  const [promoVersion, setPromoVersion] = useState(0);
  const tried = useRef('');

  useEffect(() => {
    const bump = () => setPromoVersion((n) => n + 1);
    window.addEventListener(CREATOR_PROMO_EVENT, bump);
    return () => window.removeEventListener(CREATOR_PROMO_EVENT, bump);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    const stored = readCreatorPromo();
    if (!stored?.active || !stored.couponCode) {
      tried.current = '';
      return;
    }
    if (coupon?.code || !items.length) return;
    if (tried.current === stored.couponCode) return;
    tried.current = stored.couponCode;
    dispatch(applyCoupon({ code: stored.couponCode, silent: true }));
  }, [isAuthenticated, items.length, coupon?.code, dispatch, promoVersion]);
}
