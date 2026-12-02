const Cart = require('./cart.model');
const Product = require('../product/product.model');
const Coupon = require('../coupon/coupon.model');
const ApiError = require('../../utils/ApiError');
const settingService = require('../setting/setting.service');
const { calculateGst } = require('../../utils/gst');

function resolveItemPrice(product, variant = {}) {
  if (!product) return 0;
  if (variant?.color && Array.isArray(product.colorOptions) && product.colorOptions.length > 0) {
    const matchedColor = product.colorOptions.find(
      (c) => c && c.name && String(c.name).trim().toLowerCase() === String(variant.color).trim().toLowerCase()
    );
    if (matchedColor && matchedColor.price !== undefined && matchedColor.price !== null && Number(matchedColor.price) > 0) {
      return Number(matchedColor.price);
    }
  }
  return Number(product.price) || 0;
}

function getAvailableStock(product, variant = {}) {
  if (!product) return 0;
  if (variant && (variant.size || variant.color) && Array.isArray(product.variants) && product.variants.length > 0) {
    const matched = product.variants.find((v) => {
      const matchSize = !variant.size || String(v.size || '').trim().toUpperCase() === String(variant.size || '').trim().toUpperCase();
      const matchColor = !variant.color || String(v.color || '').trim().toLowerCase() === String(variant.color || '').trim().toLowerCase();
      return matchSize && matchColor;
    });
    if (matched && matched.stock !== undefined) {
      return Math.max(0, Number(matched.stock) || 0);
    }
  }
  return Math.max(0, Number(product.stock) || 0);
}

async function calculateSummary(cart, customSettings) {
  let subtotal = 0;
  let mrpTotal = 0;

  const items = cart.items
    .filter((item) => item.product) // filter out any deleted products
    .map((item) => {
      const p = item.product;
      const price = item.price || resolveItemPrice(p, item.variant);
      const mrp = p.mrp || price;
      const availableStock = getAvailableStock(p, item.variant);
      const itemSubtotal = price * item.quantity;
      const itemMrpTotal = mrp * item.quantity;

      subtotal += itemSubtotal;
      mrpTotal += itemMrpTotal;

      return {
        _id: item._id,
        product: {
          _id: p._id,
          name: p.name,
          slug: p.slug,
          images: p.images,
          price: p.price,
          mrp: p.mrp,
          stock: p.stock,
          brand: p.brand,
          variants: p.variants,
        },
        variant: item.variant,
        quantity: item.quantity,
        maxStock: availableStock,
        price,
        itemSubtotal,
      };
    });

  const productDiscount = Math.max(0, mrpTotal - subtotal);

  let couponDiscount = 0;
  let couponDetails = null;

  if (cart.coupon && cart.coupon.isActive) {
    const c = cart.coupon;
    const now = new Date();
    if (c.startDate <= now && c.expiryDate >= now && subtotal >= (c.minOrderValue || 0)) {
      if (c.discountType === 'percentage') {
        couponDiscount = (subtotal * c.discountValue) / 100;
        if (c.maxDiscount) couponDiscount = Math.min(couponDiscount, c.maxDiscount);
      } else if (c.discountType === 'fixed') {
        couponDiscount = Math.min(subtotal, c.discountValue);
      } else if (c.discountType === 'freeDelivery') {
        couponDiscount = 0; // handled via free delivery
      }
      couponDetails = {
        _id: c._id,
        code: c.code,
        discountType: c.discountType,
        discountValue: c.discountValue,
      };
    }
  }

  // Delivery charge configuration from admin settings
  let deliverySettings = customSettings;
  if (!deliverySettings) {
    try {
      deliverySettings = await settingService.getDeliverySettings();
    } catch {
      deliverySettings = { deliveryCharge: 49, freeDeliveryThreshold: 500, isFreeDeliveryEnabled: true, isDeliveryFeeActive: true };
    }
  }

  const threshold = deliverySettings?.freeDeliveryThreshold ?? 500;
  const isFreeThreshold = deliverySettings?.isFreeDeliveryEnabled !== false && subtotal >= threshold;
  const isCouponFree = cart.coupon?.discountType === 'freeDelivery';
  const feeActive = deliverySettings?.isDeliveryFeeActive !== false;
  const baseCharge = feeActive ? (deliverySettings?.deliveryCharge ?? 49) : 0;

  const isFreeDelivery = !feeActive || isFreeThreshold || isCouponFree;
  const deliveryCharge = items.length === 0 || isFreeDelivery ? 0 : baseCharge;
  const roundedCoupon = Math.round(couponDiscount);
  const platformFee = settingService.computePlatformFee(
    deliverySettings,
    Math.max(0, subtotal - roundedCoupon),
    items.length
  );
  const gst = calculateGst({
    lines: items.map((item) => ({
      price: item.price,
      quantity: item.quantity,
      gstTreatment: item.product?.gstTreatment,
      gstRate: item.product?.gstRate,
    })),
    couponDiscount: roundedCoupon,
    deliveryCharge,
    platformFee: platformFee.amount,
    settings: deliverySettings,
  });
  const total = Math.max(0, subtotal - roundedCoupon + deliveryCharge + gst.taxAdded + platformFee.amount);

  return {
    _id: cart._id,
    user: cart.user,
    items,
    itemCount: items.reduce((sum, i) => sum + i.quantity, 0),
    coupon: couponDetails,
    summary: {
      mrpTotal,
      subtotal,
      productDiscount,
      couponDiscount: roundedCoupon,
      deliveryCharge,
      freeDeliveryThreshold: threshold,
      isFreeDelivery,
      tax: gst.tax,
      taxAdded: gst.taxAdded,
      cgst: gst.cgst,
      sgst: gst.sgst,
      igst: gst.igst,
      gstLabel: gst.label,
      gstInclusive: gst.inclusive,
      gstStoreState: deliverySettings.gstStoreState || 'Delhi',
      gstSettings: {
        gstEnabled: deliverySettings.gstEnabled,
        gstPriceMode: deliverySettings.gstPriceMode,
        gstStoreState: deliverySettings.gstStoreState,
        gstSlabThreshold: deliverySettings.gstSlabThreshold,
        gstRateUpto: deliverySettings.gstRateUpto,
        gstRateAbove: deliverySettings.gstRateAbove,
        gstCgstUpto: deliverySettings.gstCgstUpto,
        gstSgstUpto: deliverySettings.gstSgstUpto,
        gstIgstUpto: deliverySettings.gstIgstUpto,
        gstCgstAbove: deliverySettings.gstCgstAbove,
        gstSgstAbove: deliverySettings.gstSgstAbove,
        gstIgstAbove: deliverySettings.gstIgstAbove,
        gstOnDelivery: deliverySettings.gstOnDelivery,
        gstOnPlatformFee: deliverySettings.gstOnPlatformFee,
      },
      platformFee: platformFee.amount,
      platformFeeLabel: platformFee.label,
      total: Math.round(total),
    },
  };
}

async function getCart(userId) {
  let cart = await Cart.findOne({ user: userId })
    .populate('items.product')
    .populate('coupon');

  if (!cart) {
    cart = await Cart.create({ user: userId, items: [] });
  }

  return await calculateSummary(cart);
}

async function addItem(userId, { productId, quantity = 1, variant = {} }) {
  const product = await Product.findById(productId);
  if (!product || !product.isActive) {
    throw new ApiError(404, 'Product not available');
  }

  const requestedQty = Math.max(1, Number(quantity) || 1);
  const maxStock = getAvailableStock(product, variant);

  if (maxStock <= 0) {
    throw new ApiError(400, `Sorry, "${product.name}" is currently out of stock`);
  }

  let cart = await Cart.findOne({ user: userId });
  if (!cart) {
    cart = await Cart.create({ user: userId, items: [] });
  }

  const existingIndex = cart.items.findIndex(
    (item) =>
      item.product.toString() === productId &&
      (!variant.size || item.variant?.size === variant.size) &&
      (!variant.color || item.variant?.color === variant.color)
  );

  if (existingIndex > -1) {
    const newTotalQty = cart.items[existingIndex].quantity + requestedQty;
    if (newTotalQty > maxStock) {
      throw new ApiError(
        400,
        `Cannot add more items. Only ${maxStock} in stock for "${product.name}"${variant.size ? ` (Size: ${variant.size})` : ''}.`
      );
    }
    cart.items[existingIndex].quantity = newTotalQty;
    cart.items[existingIndex].price = resolveItemPrice(product, variant);
  } else {
    if (requestedQty > maxStock) {
      throw new ApiError(
        400,
        `Cannot add ${requestedQty} items. Only ${maxStock} in stock for "${product.name}"${variant.size ? ` (Size: ${variant.size})` : ''}.`
      );
    }
    cart.items.push({
      product: productId,
      variant,
      quantity: requestedQty,
      price: resolveItemPrice(product, variant),
    });
  }

  await cart.save();
  return getCart(userId);
}

async function updateItem(userId, { itemId, quantity }) {
  const cart = await Cart.findOne({ user: userId });
  if (!cart) throw new ApiError(404, 'Cart not found');

  const targetQty = Number(quantity);

  if (targetQty <= 0) {
    cart.items = cart.items.filter((item) => item._id.toString() !== itemId);
  } else {
    const item = cart.items.id(itemId);
    if (!item) throw new ApiError(404, 'Item not found in cart');

    const product = await Product.findById(item.product);
    if (!product || !product.isActive) {
      throw new ApiError(400, 'This product is no longer available');
    }

    const maxStock = getAvailableStock(product, item.variant);
    if (targetQty > maxStock) {
      throw new ApiError(
        400,
        `Maximum available stock is ${maxStock} for "${product.name}"${item.variant?.size ? ` (Size: ${item.variant.size})` : ''}`
      );
    }

    item.quantity = targetQty;
  }

  await cart.save();
  return getCart(userId);
}

async function removeItem(userId, itemId) {
  const cart = await Cart.findOne({ user: userId });
  if (!cart) throw new ApiError(404, 'Cart not found');

  cart.items = cart.items.filter((item) => item._id.toString() !== itemId);
  await cart.save();
  return getCart(userId);
}

async function clearCart(userId) {
  const cart = await Cart.findOne({ user: userId });
  if (cart) {
    cart.items = [];
    cart.coupon = null;
    await cart.save();
  }
  return getCart(userId);
}

async function applyCoupon(userId, { code }) {
  if (!code) throw new ApiError(400, 'Coupon code is required');

  const coupon = await Coupon.findOne({ code: code.toUpperCase().trim(), isActive: true });
  if (!coupon) throw new ApiError(404, 'Invalid coupon code');

  const now = new Date();
  if (coupon.startDate > now || coupon.expiryDate < now) {
    throw new ApiError(400, 'Coupon has expired');
  }

  if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) {
    throw new ApiError(400, 'Coupon usage limit reached');
  }

  let cart = await Cart.findOne({ user: userId }).populate('items.product');
  if (!cart || cart.items.length === 0) {
    throw new ApiError(400, 'Cart is empty');
  }

  const subtotal = cart.items.reduce((acc, item) => acc + (item.price || item.product?.price || 0) * item.quantity, 0);
  if (coupon.minOrderValue && subtotal < coupon.minOrderValue) {
    throw new ApiError(400, `Minimum order value of ₹${coupon.minOrderValue} required for this coupon`);
  }

  cart.coupon = coupon._id;
  await cart.save();

  return getCart(userId);
}

async function removeCoupon(userId) {
  const cart = await Cart.findOne({ user: userId });
  if (cart) {
    cart.coupon = null;
    await cart.save();
  }
  return getCart(userId);
}

module.exports = {
  getCart,
  addItem,
  updateItem,
  removeItem,
  clearCart,
  applyCoupon,
  removeCoupon,
};
