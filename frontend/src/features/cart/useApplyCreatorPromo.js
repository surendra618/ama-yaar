import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { applyCoupon } from './cartSlice';
import { readCreatorPromo } from '../creators/creatorPromo';

export function useApplyCreatorPromo() {
  const dispatch = useDispatch();
  const { isAuthenticated } = useSelector((state) => state.auth || {});
  const { items = [], coupon } = useSelector((state) => state.cart || {});
  const tried = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || tried.current) return;
    if (coupon?.code) {
      tried.current = true;
      return;
    }
    if (!items.length) return;
    const stored = readCreatorPromo();
    if (!stored?.couponCode) return;
    tried.current = true;
    dispatch(applyCoupon({ code: stored.couponCode, silent: true }));
  }, [isAuthenticated, items.length, coupon?.code, dispatch]);
}
