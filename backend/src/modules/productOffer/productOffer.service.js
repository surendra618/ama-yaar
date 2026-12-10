const ProductOffer = require('./productOffer.model');
const Setting = require('../setting/setting.model');
const ApiError = require('../../utils/ApiError');

const DEFAULT_OFFERS = [
  { title: '₹150 OFF', subtitle: 'Prepaid above ₹1849', code: 'LEVEL1FLEX', badgeText: 'Auto Applied', showBadge: true, sortOrder: 1, isActive: true },
  { title: '₹300 OFF', subtitle: 'Prepaid above ₹2699', code: 'LEVEL2FLEX', badgeText: 'Auto Applied', showBadge: true, sortOrder: 2, isActive: true },
  { title: '₹550 OFF', subtitle: 'Prepaid above ₹3599', code: 'LEVEL3FLEX', badgeText: 'Auto Applied', showBadge: true, sortOrder: 3, isActive: true },
  { title: '₹850 OFF', subtitle: 'Prepaid above ₹4999', code: 'LEVEL4FLEX', badgeText: 'Auto Applied', showBadge: true, sortOrder: 4, isActive: true },
];

async function ensureSeededOnce() {
  const settings = await Setting.findOne({ key: 'delivery' }).select('productOffersSeeded').lean();
  if (settings?.productOffersSeeded) return;

  const count = await ProductOffer.countDocuments();
  if (count === 0) {
    await ProductOffer.insertMany(DEFAULT_OFFERS);
  }
  await Setting.updateOne({ key: 'delivery' }, { $set: { productOffersSeeded: true } }, { upsert: true });
}

async function markSeeded() {
  await Setting.updateOne({ key: 'delivery' }, { $set: { productOffersSeeded: true } }, { upsert: true });
}

function sanitizePayload(payload = {}, { partial = false } = {}) {
  const out = {};
  if (!partial || payload.title !== undefined) {
    const title = String(payload.title || '').trim();
    if (!title) throw new ApiError(400, 'Offer title is required (e.g. ₹150 OFF)');
    out.title = title.slice(0, 80);
  }
  if (!partial || payload.subtitle !== undefined) {
    const subtitle = String(payload.subtitle || '').trim();
    if (!subtitle) throw new ApiError(400, 'Offer condition/subtitle is required (e.g. Prepaid above ₹1849)');
    out.subtitle = subtitle.slice(0, 140);
  }
  if (!partial || payload.code !== undefined) {
    const code = String(payload.code || '').trim().toUpperCase();
    if (!code) throw new ApiError(400, 'Offer code is required (e.g. LEVEL1FLEX)');
    out.code = code.slice(0, 40);
  }
  if (payload.badgeText !== undefined) {
    out.badgeText = String(payload.badgeText || '').trim().slice(0, 40) || 'Auto Applied';
  }
  if (payload.showBadge !== undefined) {
    out.showBadge = Boolean(payload.showBadge);
  }
  if (payload.sortOrder !== undefined) {
    const num = Number(payload.sortOrder);
    out.sortOrder = Number.isFinite(num) ? Math.round(num) : 0;
  }
  if (payload.isActive !== undefined) {
    out.isActive = Boolean(payload.isActive);
  }
  return out;
}

async function listAdmin() {
  await ensureSeededOnce();
  return ProductOffer.find().sort({ sortOrder: 1, createdAt: 1 }).lean();
}

async function listPublic() {
  await ensureSeededOnce();
  return ProductOffer.find({ isActive: true }).sort({ sortOrder: 1, createdAt: 1 }).lean();
}

async function getById(id) {
  const offer = await ProductOffer.findById(id).lean();
  if (!offer) throw new ApiError(404, 'Product offer not found');
  return offer;
}

async function create(payload) {
  const data = sanitizePayload(payload, { partial: false });
  const offer = await ProductOffer.create(data);
  await markSeeded();
  return offer;
}

async function update(id, payload) {
  const data = sanitizePayload(payload, { partial: true });
  const offer = await ProductOffer.findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true });
  if (!offer) throw new ApiError(404, 'Product offer not found');
  return offer;
}

async function remove(id) {
  const offer = await ProductOffer.findByIdAndDelete(id);
  if (!offer) throw new ApiError(404, 'Product offer not found');
  await markSeeded();
  return offer;
}

module.exports = {
  listAdmin,
  listPublic,
  getById,
  create,
  update,
  remove,
};
