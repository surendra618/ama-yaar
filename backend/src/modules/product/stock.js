const Product = require('./product.model');
const ApiError = require('../../utils/ApiError');
const { reportStockChange } = require('./lowStock');

// One set of rules for price and stock, used by the cart and by orders.

const sizeKey = (value) => String(value || '').trim().toUpperCase();
const colorKey = (value) => String(value || '').trim().toLowerCase();

function findVariant(product, variant = {}) {
  if (!product || !variant || (!variant.size && !variant.color)) return null;
  if (!Array.isArray(product.variants) || product.variants.length === 0) return null;
  return product.variants.find((v) => {
    const matchSize = !variant.size || sizeKey(v.size) === sizeKey(variant.size);
    const matchColor = !variant.color || colorKey(v.color) === colorKey(variant.color);
    return matchSize && matchColor;
  }) || null;
}

function resolveItemPrice(product, variant = {}) {
  if (!product) return 0;
  if (variant?.color && Array.isArray(product.colorOptions) && product.colorOptions.length > 0) {
    const matchedColor = product.colorOptions.find(
      (c) => c && c.name && colorKey(c.name) === colorKey(variant.color)
    );
    if (matchedColor && Number(matchedColor.price) > 0) return Number(matchedColor.price);
  }
  return Number(product.price) || 0;
}

function getAvailableStock(product, variant = {}) {
  if (!product) return 0;
  const matched = findVariant(product, variant);
  if (matched && matched.stock !== undefined && matched.stock !== null) {
    return Math.max(0, Number(matched.stock) || 0);
  }
  return Math.max(0, Number(product.stock) || 0);
}

function itemLabel(name, variant = {}) {
  const parts = [variant?.size && `Size: ${variant.size}`, variant?.color && `Colour: ${variant.color}`].filter(Boolean);
  return `"${name}"${parts.length ? ` (${parts.join(', ')})` : ''}`;
}

// Change one line's stock. With a minimum, the change happens only if that much stock is there,
// checked and written in one step so two buyers cannot both take the last unit.
async function changeLineStock({ product: productId, variant, quantity, name }, sign, { force = false } = {}) {
  const qty = Number(quantity) || 0;
  if (!productId || qty <= 0) return true;

  const before = await Product.findById(productId).select('name stock variants').lean();
  if (!before) {
    if (sign < 0 && !force) throw new ApiError(400, `${itemLabel(name || 'Product', variant)} is no longer available`);
    return true;
  }

  const matched = findVariant(before, variant);
  const useVariant = matched && matched.stock !== undefined && matched.stock !== null;
  const filter = { _id: productId };
  const inc = { stock: sign * qty };

  if (useVariant) {
    inc['variants.$[line].stock'] = sign * qty;
    if (sign < 0 && !force) filter.variants = { $elemMatch: { _id: matched._id, stock: { $gte: qty } } };
  } else if (sign < 0 && !force) {
    filter.stock = { $gte: qty };
  }

  const result = await Product.updateOne(
    filter,
    { $inc: inc },
    useVariant ? { arrayFilters: [{ 'line._id': matched._id }] } : {}
  );

  if (!result.modifiedCount) {
    if (sign > 0 || force) return true;
    const left = useVariant ? Math.max(0, Number(matched.stock) || 0) : Math.max(0, Number(before.stock) || 0);
    throw new ApiError(
      400,
      left > 0
        ? `Not enough stock for ${itemLabel(before.name || name, variant)}. Only ${left} left.`
        : `${itemLabel(before.name || name, variant)} is out of stock.`
    );
  }

  if (sign < 0) {
    Product.findById(productId).select('name stock variants').lean()
      .then((after) => reportStockChange(before, after))
      .catch(() => {});
  }
  return true;
}

// Take stock for every line of an order, or none: if one line is short, the lines
// already taken are given back and the error names the item.
async function takeStock(lines, { force = false } = {}) {
  const taken = [];
  try {
    for (const line of lines) {
      await changeLineStock(line, -1, { force });
      taken.push(line);
    }
  } catch (err) {
    for (const line of taken) {
      await changeLineStock(line, 1).catch(() => {});
    }
    throw err;
  }
}

async function returnStock(lines) {
  for (const line of lines) {
    await changeLineStock(line, 1).catch((err) => console.warn('[stock] Return failed:', err.message));
  }
}

// Did this order take stock? New orders record it; older ones are inferred from how stock used to work
// (COD at placement, online only after payment).
function wasStockDeducted(order) {
  if (typeof order?.stockDeducted === 'boolean') return order.stockDeducted;
  if (order?.paymentInfo?.provider === 'cod') return true;
  return ['paid', 'refund_pending', 'refunded'].includes(order?.paymentInfo?.status);
}

module.exports = {
  findVariant,
  resolveItemPrice,
  getAvailableStock,
  takeStock,
  returnStock,
  wasStockDeducted,
};
