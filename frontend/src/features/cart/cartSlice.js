import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../lib/axios';
import { calculateGst } from '../../utils/gst';

export const getAvailableStock = (product, variant = {}) => {
  if (!product) return 99;
  const vSize = typeof variant === 'object' ? variant?.size : variant;
  const vColor = typeof variant === 'object' ? variant?.color : '';
  if (vSize && Array.isArray(product.variants) && product.variants.length > 0) {
    const matched = product.variants.find((v) => {
      const matchSize = String(v.size || '').trim().toUpperCase() === String(vSize || '').trim().toUpperCase();
      const matchColor = !vColor || String(v.color || '').trim().toLowerCase() === String(vColor || '').trim().toLowerCase();
      return matchSize && matchColor;
    });
    if (matched && matched.stock !== undefined) {
      return Math.max(0, Number(matched.stock) || 0);
    }
  }
  return Number(product.stock) !== undefined ? Math.max(0, Number(product.stock) || 0) : 99;
};

const recalcLocalSummary = (state) => {
  const subtotal = state.items.reduce((s, i) => s + (i.price || 0) * (i.quantity || 1), 0);
  const mrpTotal = state.items.reduce(
    (s, i) => s + Math.max(Number(i.product?.mrp) || 0, Number(i.price) || 0) * (i.quantity || 1),
    0
  );
  const settings = state.feeSettings || {};
  const couponDiscount = Math.min(subtotal, Number(state.summary?.couponDiscount || 0));
  const net = Math.max(0, subtotal - couponDiscount);
  // Same delivery rules as the server: admin settings, judged after the coupon.
  const threshold = Number(settings.freeDeliveryThreshold ?? state.summary?.freeDeliveryThreshold ?? 500);
  const feeActive = settings.isDeliveryFeeActive !== false;
  const isFree = !feeActive || (settings.isFreeDeliveryEnabled !== false && net >= threshold);
  const deliveryCharge = state.items.length === 0 || isFree ? 0 : Number(settings.deliveryCharge ?? 49);
  let platformFee = 0;
  if (state.items.length > 0 && settings.platformFeeEnabled) {
    const value = Math.max(0, Number(settings.platformFeeValue) || 0);
    platformFee = settings.platformFeeType === 'percent'
      ? Math.round((net * Math.min(value, 100)) / 100)
      : Math.round(value);
  }
  const gst = calculateGst({
    lines: state.items.map((item) => ({
      price: item.price,
      quantity: item.quantity || 1,
      gstTreatment: item.product?.gstTreatment,
      gstRate: item.product?.gstRate,
    })),
    couponDiscount: state.summary?.couponDiscount || 0,
    deliveryCharge,
    platformFee,
    settings,
  });
  const total = Math.max(0, Math.round(net + deliveryCharge + gst.taxAdded + platformFee));
  state.itemCount = state.items.reduce((s, i) => s + (i.quantity || 1), 0);
  state.summary = {
    ...state.summary,
    mrpTotal,
    subtotal,
    deliveryCharge,
    freeDeliveryThreshold: threshold,
    isFreeDelivery: isFree,
    tax: gst.tax,
    taxAdded: gst.taxAdded,
    goodsTax: gst.goodsTax,
    chargesTax: gst.chargesTax,
    chargesInclusive: gst.chargesInclusive,
    cgst: gst.cgst,
    sgst: gst.sgst,
    igst: gst.igst,
    gstLabel: gst.label,
    gstInclusive: gst.inclusive,
    gstStoreState: settings.gstStoreState || 'Delhi',
    gstSettings: settings,
    platformFee,
    platformFeeLabel: settings.platformFeeLabel || 'Platform fee',
    total,
  };
  try {
    localStorage.setItem('ay_guest_cart', JSON.stringify(state.items));
  } catch (_) {}
};

export const fetchCart = createAsyncThunk('cart/fetch', async (arg = {}, { getState, rejectWithValue }) => {
  const paymentMode = typeof arg === 'object' ? arg?.paymentMode : undefined;
  const phone = typeof arg === 'object' ? arg?.phone : undefined;
  const silent = typeof arg === 'object' && Boolean(arg?.silent);
  const { auth } = getState();
  if (auth?.isAuthenticated) {
    try {
      // Sync guest cart items to backend cart if any exist
      let guestItems = [];
      try {
        guestItems = JSON.parse(localStorage.getItem('ay_guest_cart') || '[]');
      } catch (_) {}

      if (guestItems && guestItems.length > 0) {
        for (const gItem of guestItems) {
          const pid = gItem.productId || gItem.product?._id;
          if (pid) {
            try {
              await api.post('/cart/items', {
                productId: pid,
                quantity: gItem.quantity || 1,
                variant: gItem.variant,
              });
            } catch (syncErr) {
              console.warn('Backend cart sync notice:', syncErr.message);
            }
          }
        }
        try {
          localStorage.removeItem('ay_guest_cart');
        } catch (_) {}
      }

      const params = {};
      if (paymentMode) params.paymentMode = paymentMode;
      if (phone) params.phone = phone;
      const { data } = await api.get('/cart', {
        params: Object.keys(params).length ? params : undefined,
        ...(silent ? { skipLoader: true } : {}),
      });
      return data.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
  try {
    const { data } = await api.get('/settings/delivery');
    return { guestSettings: data.data || data };
  } catch {
    return null;
  }
});

export const addToCart = createAsyncThunk(
  'cart/addItem',
  async ({ productId, product, quantity = 1, variant }, { getState, rejectWithValue }) => {
    const { auth } = getState();
    if (auth?.isAuthenticated) {
      try {
        const { data } = await api.post('/cart/items', { productId, quantity, variant });
        return data.data;
      } catch (err) {
        return rejectWithValue(err.response?.data?.message || err.message);
      }
    }
    return {
      isLocal: true,
      item: {
        productId,
        product,
        quantity,
        variant,
      },
    };
  }
);

export const updateCartItem = createAsyncThunk(
  'cart/updateItem',
  async ({ itemId, quantity, paymentMode, phone }, { getState, rejectWithValue }) => {
    const { auth } = getState();
    if (auth?.isAuthenticated && !String(itemId).startsWith('guest_')) {
      try {
        const { data } = await api.put(`/cart/items/${itemId}`, {
          quantity,
          ...(paymentMode ? { paymentMode } : {}),
          ...(phone ? { phone } : {}),
        });
        return data.data;
      } catch (err) {
        return rejectWithValue(err.response?.data?.message || err.message);
      }
    }
    return { isLocalUpdate: true, itemId, quantity };
  }
);

export const removeCartItem = createAsyncThunk(
  'cart/removeItem',
  async (arg, { getState, rejectWithValue }) => {
    const itemId = typeof arg === 'object' ? arg?.itemId : arg;
    const paymentMode = typeof arg === 'object' ? arg?.paymentMode : undefined;
    const phone = typeof arg === 'object' ? arg?.phone : undefined;
    const { auth } = getState();
    if (auth?.isAuthenticated && !String(itemId).startsWith('guest_')) {
      try {
        const params = {};
        if (paymentMode) params.paymentMode = paymentMode;
        if (phone) params.phone = phone;
        const { data } = await api.delete(`/cart/items/${itemId}`, {
          params: Object.keys(params).length ? params : undefined,
        });
        return data.data;
      } catch (err) {
        return rejectWithValue(err.response?.data?.message || err.message);
      }
    }
    return { isLocalRemove: true, itemId };
  }
);

export const applyCoupon = createAsyncThunk(
  'cart/applyCoupon',
  async (codeOrPayload, { rejectWithValue }) => {
    const code = typeof codeOrPayload === 'string' ? codeOrPayload : codeOrPayload?.code;
    const paymentMode = typeof codeOrPayload === 'object' ? codeOrPayload?.paymentMode : undefined;
    const phone = typeof codeOrPayload === 'object' ? codeOrPayload?.phone : undefined;
    const silent = typeof codeOrPayload === 'object' && codeOrPayload?.silent;
    try {
      const { data } = await api.post(
        '/cart/coupon',
        {
          code,
          ...(paymentMode ? { paymentMode } : {}),
          ...(phone ? { phone } : {}),
        },
        silent ? { skipErrorToast: true } : undefined
      );
      return data.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
);

export const removeCoupon = createAsyncThunk(
  'cart/removeCoupon',
  async (arg = {}, { rejectWithValue }) => {
    const paymentMode = typeof arg === 'object' ? arg?.paymentMode : undefined;
    const phone = typeof arg === 'object' ? arg?.phone : undefined;
    try {
      const params = {};
      if (paymentMode) params.paymentMode = paymentMode;
      if (phone) params.phone = phone;
      const { data } = await api.delete('/cart/coupon', {
        params: Object.keys(params).length ? params : undefined,
      });
      return data.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
);

export const clearCart = createAsyncThunk('cart/clear', async (_, { getState, rejectWithValue }) => {
  const { auth } = getState();
  try {
    localStorage.removeItem('ay_guest_cart');
  } catch (_) {}
  if (auth?.isAuthenticated) {
    try {
      const { data } = await api.delete('/cart');
      return data.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
  return { items: [], itemCount: 0, summary: {} };
});

const getInitialGuestItems = () => {
  try {
    return JSON.parse(localStorage.getItem('ay_guest_cart') || '[]');
  } catch {
    return [];
  }
};

const initialGuestItems = getInitialGuestItems();
const initialSubtotal = initialGuestItems.reduce((s, i) => s + (i.price || 0) * (i.quantity || 1), 0);

const cartSlice = createSlice({
  name: 'cart',
  initialState: {
    items: initialGuestItems,
    itemCount: initialGuestItems.reduce((s, i) => s + (i.quantity || 1), 0),
    coupon: null,
    summary: {
      mrpTotal: initialGuestItems.reduce((s, i) => s + (i.product?.mrp || i.price || 0) * (i.quantity || 1), 0),
      subtotal: initialSubtotal,
      productDiscount: 0,
      couponDiscount: 0,
      deliveryCharge: initialGuestItems.length === 0 || initialSubtotal >= 500 ? 0 : 49,
      tax: 0,
      gstLabel: 'GST',
      total: initialSubtotal + (initialGuestItems.length === 0 || initialSubtotal >= 500 ? 0 : 49),
    },
    loading: false,
    actionLoading: false,
    error: null,
    couponError: null,
    isDrawerOpen: false,
  },
  reducers: {
    openDrawer: (state) => {
      state.isDrawerOpen = true;
    },
    closeDrawer: (state) => {
      state.isDrawerOpen = false;
    },
    toggleDrawer: (state) => {
      state.isDrawerOpen = !state.isDrawerOpen;
    },
    resetCart: (state) => {
      state.items = [];
      state.itemCount = 0;
      state.coupon = null;
      state.summary = {
        mrpTotal: 0,
        subtotal: 0,
        productDiscount: 0,
        couponDiscount: 0,
        deliveryCharge: 0,
        tax: 0,
        total: 0,
      };
      state.isDrawerOpen = false;
      try {
        localStorage.removeItem('ay_guest_cart');
      } catch (_) {}
    },
    clearCouponError: (state) => {
      state.couponError = null;
    },
  },
  extraReducers: (builder) => {
    const handleCartData = (state, action) => {
      state.loading = false;
      state.actionLoading = false;

      if (action.payload?.isLocal && action.payload.item) {
        const { product, productId, quantity, variant } = action.payload.item;
        const price = product?.price || 0;
        const maxStock = getAvailableStock(product, variant);
        const existingIdx = state.items.findIndex(
          (i) =>
            (i.product?._id === productId || i.productId === productId) &&
            (!variant?.size || i.variant?.size === variant.size || i.variant === variant.size)
        );
        if (existingIdx > -1) {
          const newQty = Math.min(maxStock, state.items[existingIdx].quantity + Number(quantity));
          state.items[existingIdx].quantity = newQty;
          state.items[existingIdx].maxStock = maxStock;
        } else {
          const qty = Math.min(maxStock, Math.max(1, Number(quantity)));
          state.items.push({
            _id: 'guest_' + Date.now(),
            product: product || { _id: productId, price, images: [], stock: maxStock },
            productId,
            variant: typeof variant === 'object' ? variant : { size: variant },
            quantity: qty,
            maxStock,
            price,
            itemSubtotal: price * qty,
          });
        }
        recalcLocalSummary(state);
      } else if (action.payload?.isLocalUpdate) {
        const { itemId, quantity } = action.payload;
        const idx = state.items.findIndex((i) => i._id === itemId);
        if (idx > -1) {
          const item = state.items[idx];
          const maxStock = item.maxStock ?? getAvailableStock(item.product, item.variant);
          const validQty = Math.min(maxStock, Number(quantity));
          state.items[idx].quantity = validQty;
          state.items[idx].maxStock = maxStock;
          state.items[idx].itemSubtotal = (state.items[idx].price || 0) * validQty;
        }
        recalcLocalSummary(state);
      } else if (action.payload?.isLocalRemove) {
        state.items = state.items.filter((i) => i._id !== action.payload.itemId);
        recalcLocalSummary(state);
      } else if (action.payload?.guestSettings) {
        state.feeSettings = action.payload.guestSettings;
        state.loading = false;
        recalcLocalSummary(state);
      } else if (action.payload) {
        state.items = action.payload.items || [];
        state.itemCount = action.payload.itemCount || 0;
        state.coupon = action.payload.coupon;
        state.summary = action.payload.summary || state.summary;
        state.couponError = null;
      }
    };

    builder
      .addCase(fetchCart.pending, (state, action) => {
        if (!action.meta.arg?.silent) {
          state.loading = true;
        }
      })
      .addCase(fetchCart.fulfilled, (state, action) => {
        if (action.payload) handleCartData(state, action);
        else state.loading = false;
      })
      .addCase(fetchCart.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(addToCart.pending, (state) => {
        state.actionLoading = true;
      })
      .addCase(addToCart.fulfilled, (state, action) => {
        handleCartData(state, action);
        state.isDrawerOpen = true;
      })
      .addCase(addToCart.rejected, (state, action) => {
        state.actionLoading = false;
        state.error = action.payload;
      })
      .addCase(updateCartItem.fulfilled, handleCartData)
      .addCase(updateCartItem.rejected, (state, action) => {
        state.actionLoading = false;
        state.error = action.payload;
      })
      .addCase(removeCartItem.fulfilled, handleCartData)
      .addCase(applyCoupon.pending, (state) => {
        state.actionLoading = true;
        state.couponError = null;
      })
      .addCase(applyCoupon.fulfilled, handleCartData)
      .addCase(applyCoupon.rejected, (state, action) => {
        state.actionLoading = false;
        state.couponError = action.payload;
      })
      .addCase(removeCoupon.fulfilled, handleCartData)
      .addCase(clearCart.fulfilled, handleCartData)
      .addCase('orders/create/fulfilled', (state) => {
        state.items = [];
        state.itemCount = 0;
        state.coupon = null;
        state.summary = {
          mrpTotal: 0,
          subtotal: 0,
          productDiscount: 0,
          couponDiscount: 0,
          deliveryCharge: 0,
          tax: 0,
          total: 0,
        };
        state.isDrawerOpen = false;
        try {
          localStorage.removeItem('ay_guest_cart');
        } catch (_) {}
      });
  },
});

export const {
  openDrawer,
  closeDrawer,
  toggleDrawer,
  resetCart,
  clearCouponError,
} = cartSlice.actions;
export default cartSlice.reducer;
