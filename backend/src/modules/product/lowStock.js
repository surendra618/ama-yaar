const Product = require('./product.model');
const settingService = require('../setting/setting.service');
const { notifyAdmins } = require('../notification/adminNotifier');
const { lowStockTemplate } = require('../../utils/emailTemplates');
const env = require('../../config/env');

function crossedThreshold(previous, next, threshold) {
  const prev = Number(previous);
  const curr = Number(next);
  if (!Number.isFinite(prev) || !Number.isFinite(curr)) return false;
  return prev > threshold && curr <= threshold;
}

function sendLowStockAlert({ productId, name, stock, variantSize, threshold }) {
  const qty = Number(stock);
  const isOut = qty <= 0;
  const label = variantSize ? `${name} (Size ${variantSize})` : name;
  const subject = isOut
    ? `Out of stock: ${label}`
    : `Low stock: ${label} (${Math.max(0, qty)} left)`;
  const text = isOut
    ? `${label} is now out of stock. Your low-stock threshold is ${threshold} units.`
    : `${label} dropped to ${Math.max(0, qty)} units, at or below the low-stock threshold of ${threshold}.`;
  const adminBase = String(env.adminUrl || 'http://localhost:5174').replace(/\/$/, '');

  notifyAdmins({
    event: 'lowStock',
    subject,
    text,
    html: lowStockTemplate({
      productName: name,
      variantSize,
      stock: qty,
      threshold,
      viewUrl: `${adminBase}/products/${productId}/edit`,
    }),
  }).catch(() => {});
}

/**
 * Notify once when product or size stock crosses from above the admin threshold to at or below it.
 */
async function reportStockChange(before, after) {
  if (!before || !after) return;
  const threshold = await settingService.getLowStockThreshold();
  const name = after.name || before.name || 'Product';
  const productId = after._id || before._id;

  const variantAlerts = [];
  const beforeBySize = new Map(
    (before.variants || []).map((variant) => [String(variant.size || '').trim().toUpperCase(), variant])
  );
  for (const variant of after.variants || []) {
    const prev = beforeBySize.get(String(variant.size || '').trim().toUpperCase());
    if (!prev || !variant.size) continue;
    if (crossedThreshold(prev.stock, variant.stock, threshold)) {
      variantAlerts.push(variant);
    }
  }

  if (variantAlerts.length > 0) {
    variantAlerts.forEach((variant) => {
      sendLowStockAlert({
        productId,
        name,
        stock: variant.stock,
        variantSize: variant.size,
        threshold,
      });
    });
    return;
  }

  if (crossedThreshold(before.stock, after.stock, threshold)) {
    sendLowStockAlert({
      productId,
      name,
      stock: after.stock,
      threshold,
    });
  }
}

/**
 * Decrement product (and matching size) stock, then alert if the sale crossed the threshold.
 */
async function decrementAndNotify({ productId, quantity, variantSize }) {
  const qty = Number(quantity);
  if (!productId || !Number.isFinite(qty) || qty <= 0) return;

  const before = await Product.findById(productId).select('name stock variants').lean();
  if (!before) return;

  const updated = await Product.findByIdAndUpdate(
    productId,
    { $inc: { stock: -qty } },
    { new: true }
  ).select('name stock variants').lean();
  if (!updated) return;

  let after = updated;
  if (variantSize) {
    const sizeKey = String(variantSize).trim().toUpperCase();
    const variant = (before.variants || []).find(
      (item) => String(item.size || '').trim().toUpperCase() === sizeKey
    );
    if (variant?.size) {
      await Product.updateOne(
        { _id: productId, 'variants.size': variant.size },
        { $inc: { 'variants.$.stock': -qty } }
      );
      after = await Product.findById(productId).select('name stock variants').lean();
    }
  }

  await reportStockChange(before, after || updated);
}

module.exports = {
  reportStockChange,
  decrementAndNotify,
};
