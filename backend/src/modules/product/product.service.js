const Product = require('./product.model');
const Category = require('../category/category.model');
const Review = require('../review/review.model');
const ApiError = require('../../utils/ApiError');
const settingService = require('../setting/setting.service');
const { reportStockChange } = require('./lowStock');

const Order = require('../order/order.model');

const MAX_PAGE_SIZE = 200;

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Turn database errors into clear messages instead of hiding them.
function toApiError(err) {
  if (err instanceof ApiError) return err;
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0] || 'value';
    return new ApiError(409, `Another product already uses this ${field === 'slug' ? 'URL (slug)' : field}.`);
  }
  if (err?.name === 'ValidationError') {
    const first = Object.values(err.errors || {})[0];
    return new ApiError(400, first?.message || 'Product details are not valid.');
  }
  if (err?.name === 'CastError') {
    return new ApiError(400, `Invalid value for ${err.path}.`);
  }
  return new ApiError(500, err?.message || 'Something went wrong while saving the product.');
}

async function uniqueSlug(base, excludeId) {
  const root = base || `product-${Date.now()}`;
  let candidate = root;
  for (let n = 2; n < 200; n += 1) {
    const clash = await Product.exists({ slug: candidate, ...(excludeId ? { _id: { $ne: excludeId } } : {}) });
    if (!clash) return candidate;
    candidate = `${root}-${n}`;
  }
  return `${root}-${Date.now()}`;
}

function discountOf(price, mrp) {
  const p = Number(price);
  const m = Number(mrp);
  return m > 0 && m > p ? Math.round(((m - p) / m) * 100) : 0;
}

function slugify(text) {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-');
}

// options.isAdmin: only admins may see inactive products or the stock counts.
async function list(query = {}, { isAdmin = false } = {}) {
  try {
    const {
      search,
      category,
      subCategory,
      gender,
      uncategorized,
      brand,
      minPrice,
      maxPrice,
      minRating,
      minDiscount,
      inStock,
      stockStatus,
      isFeatured,
      isTrending,
      isBestSeller,
      isNewArrival,
      sort = 'newest',
      page = 1,
      limit = 12,
      isActive,
      activeOnly,
      includeInactive = 'false',
      includeCounts = 'false',
    } = query;

    // Archived products never show in lists.
    const filter = { isDeleted: { $ne: true } };
    const andConditions = [];
    const matchNothing = () => andConditions.push({ _id: { $in: [] } });

    // By default, only active products are returned to public/users.
    // Inactive products are only included if caller explicitly passes activeOnly='false' or includeInactive='true'.
    const shouldFilterActive =
      activeOnly === 'true' ||
      (activeOnly !== 'false' && includeInactive !== 'true');

    if (!isAdmin) {
      filter.isActive = true;
    } else if (isActive === 'true' || isActive === true) {
      filter.isActive = true;
    } else if (isActive === 'false' || isActive === false) {
      filter.isActive = false;
    } else if (shouldFilterActive) {
      filter.isActive = true;
    }

    const searchText = String(search || '').trim().slice(0, 100);
    if (searchText) {
      const pattern = escapeRegex(searchText);
      andConditions.push({
        $or: [
          { name: { $regex: pattern, $options: 'i' } },
          { sku: { $regex: pattern, $options: 'i' } },
          { description: { $regex: pattern, $options: 'i' } },
          { brand: { $regex: pattern, $options: 'i' } },
          { tags: { $in: [new RegExp(pattern, 'i')] } },
        ],
      });
    }

    if (uncategorized === 'true' || uncategorized === true) {
      andConditions.push({
        $or: [{ category: null }, { category: { $exists: false } }],
      });
    } else if (category) {
      let rootCatId = null;
      if (!String(category).match(/^[0-9a-fA-F]{24}$/)) {
        const catDoc = await Category.findOne({ slug: category }).select('_id');
        if (catDoc) rootCatId = catDoc._id;
      } else {
        rootCatId = category;
      }

      if (rootCatId) {
        const childCats = await Category.find({ parent: rootCatId }).select('_id');
        const childIds = childCats.map((c) => c._id);
        const grandChildCats = childIds.length
          ? await Category.find({ parent: { $in: childIds } }).select('_id')
          : [];
        const catIds = [rootCatId, ...childIds, ...grandChildCats.map((c) => c._id)];
        andConditions.push({
          $or: [
            { category: { $in: catIds } },
            { subCategory: { $in: catIds } },
            { additionalCategories: { $in: catIds } },
          ],
        });
      } else {
        // An unknown category has no products (it must not fall back to the whole catalogue).
        matchNothing();
      }
    }

    if (gender) {
      const g = String(gender).trim().toLowerCase();
      if (g === 'men') {
        andConditions.push({
          $or: [{ gender: { $in: ['Men', 'Unisex'] } }, { gender: { $exists: false } }],
        });
      } else if (g === 'women') {
        andConditions.push({
          $or: [{ gender: { $in: ['Women', 'Unisex'] } }, { gender: { $exists: false } }],
        });
      } else if (g === 'kids') {
        filter.gender = 'Kids';
      } else if (g === 'unisex') {
        andConditions.push({
          $or: [{ gender: 'Unisex' }, { gender: { $exists: false } }],
        });
      }
    }

    if (subCategory) {
      if (String(subCategory).match(/^[0-9a-fA-F]{24}$/)) {
        filter.subCategory = subCategory;
      } else {
        const subDoc = await Category.findOne({ slug: subCategory });
        if (subDoc) filter.subCategory = subDoc._id;
        else matchNothing();
      }
    }

    if (andConditions.length > 0) {
      filter.$and = andConditions;
    }

    if (brand) {
      const brands = (Array.isArray(brand) ? brand : String(brand).split(','))
        .map((b) => String(b).trim())
        .filter(Boolean);
      if (brands.length) {
        filter.brand = { $in: brands.map((b) => new RegExp(`^${escapeRegex(b)}$`, 'i')) };
      }
    }

    const asNumber = (value) => {
      const n = Number(value);
      return value !== undefined && value !== '' && Number.isFinite(n) ? n : undefined;
    };
    const lowPrice = asNumber(minPrice);
    const highPrice = asNumber(maxPrice);
    if (lowPrice !== undefined || highPrice !== undefined) {
      filter.price = {};
      if (lowPrice !== undefined) filter.price.$gte = lowPrice;
      if (highPrice !== undefined) filter.price.$lte = highPrice;
    }

    if (asNumber(minRating) !== undefined) filter.rating = { $gte: asNumber(minRating) };
    if (asNumber(minDiscount) !== undefined) filter.discount = { $gte: asNumber(minDiscount) };
    const lowStockThreshold = await settingService.getLowStockThreshold();
    if (stockStatus === 'in_stock') filter.stock = { $gt: 0 };
    else if (stockStatus === 'low_stock') filter.stock = { $gt: 0, $lte: lowStockThreshold };
    else if (stockStatus === 'out_of_stock') filter.stock = { $lte: 0 };
    else if (inStock === 'true' || inStock === true) filter.stock = { $gt: 0 };
    else if (inStock === 'false' || inStock === false) filter.stock = { $lte: 0 };

    if (isFeatured === 'true' || isFeatured === true) filter.isFeatured = true;
    if (isTrending === 'true' || isTrending === true) filter.isTrending = true;
    if (isBestSeller === 'true' || isBestSeller === true) filter.isBestSeller = true;
    if (isNewArrival === 'true' || isNewArrival === true) filter.isNewArrival = true;

    let sortOption = { isFeatured: -1, createdAt: -1, _id: -1 };
    if (sort === 'price-asc') sortOption = { price: 1, _id: -1 };
    else if (sort === 'price-desc') sortOption = { price: -1, _id: -1 };
    else if (sort === 'rating-desc') sortOption = { rating: -1, numReviews: -1, _id: -1 };
    else if (sort === 'discount-desc') sortOption = { discount: -1, _id: -1 };
    else if (sort === 'stock-asc') sortOption = { stock: 1, _id: -1 };
    else if (sort === 'stock-desc') sortOption = { stock: -1, _id: -1 };
    else if (sort === 'oldest') sortOption = { createdAt: 1, _id: 1 };

    const pageNum = Math.max(1, Math.floor(Number(page)) || 1);
    const limitNum = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(Number(limit)) || 12));
    const skip = (pageNum - 1) * limitNum;

    const total = await Product.countDocuments(filter);
    const products = await Product.find(filter)
      .populate('category', 'name slug')
      .populate('subCategory', 'name slug')
      .populate('additionalCategories', 'name slug')
      .sort(sortOption)
      .skip(skip)
      .limit(limitNum);

    let counts = undefined;
    if (includeCounts === 'true' && isAdmin) {
      const live = { isDeleted: { $ne: true } };
      const [all, active, inactive, lowStock, outOfStock] = await Promise.all([
        Product.countDocuments(live),
        Product.countDocuments({ ...live, isActive: true }),
        Product.countDocuments({ ...live, isActive: false }),
        Product.countDocuments({ ...live, stock: { $gt: 0, $lte: lowStockThreshold } }),
        Product.countDocuments({ ...live, stock: { $lte: 0 } }),
      ]);
      counts = { all, active, inactive, lowStock, outOfStock, lowStockThreshold };
    }

    return {
      products,
      ...(counts ? { counts } : {}),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum) || 1,
      },
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getByIdOrSlug(idOrSlug, query = {}, { isAdmin = false } = {}) {
  try {
    const { includeInactive = 'false' } = query;
    let doc;
    if (idOrSlug.match(/^[0-9a-fA-F]{24}$/)) {
      doc = await Product.findById(idOrSlug)
        .populate('category', 'name slug parent')
        .populate('subCategory', 'name slug')
        .populate('additionalCategories', 'name slug');
    }
    if (!doc) {
      doc = await Product.findOne({ slug: idOrSlug })
        .populate('category', 'name slug parent')
        .populate('subCategory', 'name slug')
        .populate('additionalCategories', 'name slug');
    }
    if (!doc || doc.isDeleted) throw new ApiError(404, 'Product not found');

    // Inactive products are only shown to admins who ask for them.
    if (!doc.isActive && !(isAdmin && (includeInactive === 'true' || includeInactive === true))) {
      throw new ApiError(404, 'Product not found or unavailable');
    }

    const catId = doc.category?._id || doc.category;
    const subCatId = doc.subCategory?._id || doc.subCategory;

    // 1. Fetch related products from same sub-category / category first
    let related = [];
    if (subCatId) {
      related = await Product.find({
        subCategory: subCatId,
        _id: { $ne: doc._id },
        isActive: true,
        isDeleted: { $ne: true },
      })
        .limit(8)
        .populate('category', 'name slug')
        .populate('subCategory', 'name slug');
    }

    if (related.length < 8 && catId) {
      const existingIds = [doc._id, ...related.map((p) => p._id)];
      const moreFromCat = await Product.find({
        category: catId,
        _id: { $nin: existingIds },
        isActive: true,
        isDeleted: { $ne: true },
      })
        .limit(8 - related.length)
        .populate('category', 'name slug')
        .populate('subCategory', 'name slug');
      related = [...related, ...moreFromCat];
    }

    // 2. If this category does not have enough products ("if the product is not much more"),
    // fetch real products from other categories so customers always get full recommendations!
    if (related.length < 8) {
      const existingIds = [doc._id, ...related.map((p) => p._id)];
      const otherCatProducts = await Product.find({
        _id: { $nin: existingIds },
        isActive: true,
        isDeleted: { $ne: true },
      })
        .sort({ isFeatured: -1, rating: -1, createdAt: -1 })
        .limit(8 - related.length)
        .populate('category', 'name slug')
        .populate('subCategory', 'name slug');
      related = [...related, ...otherCatProducts];
    }

    const docObj = doc.toObject();
    docObj.related = related;

    // Dynamically calculate genuine ratings & reviews from DB
    try {
      const realReviews = await Review.find({ product: doc._id, isApproved: true }).select('rating').lean();
      const realCount = realReviews.length;
      docObj.numReviews = realCount;
      docObj.rating = realCount > 0
        ? Number((realReviews.reduce((sum, r) => sum + r.rating, 0) / realCount).toFixed(1))
        : 0;
    } catch (_) {}

    return docObj;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(500, err.message);
  }
}

async function getFilterOptions(query = {}) {
  try {
    const brands = await Product.distinct('brand', { isActive: true, isDeleted: { $ne: true } });
    const priceStats = await Product.aggregate([
      { $match: { isActive: true, isDeleted: { $ne: true } } },
      { $group: { _id: null, minPrice: { $min: '$price' }, maxPrice: { $max: '$price' } } },
    ]);
    const categories = await Category.find({ isActive: true, parent: null }).select('name slug');

    return {
      brands: brands.filter(Boolean),
      minPrice: priceStats[0]?.minPrice || 0,
      maxPrice: priceStats[0]?.maxPrice || 150000,
      categories,
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function create(data = {}) {
  const payload = { ...data };
  delete payload._id;
  delete payload.isDeleted;
  payload.slug = await uniqueSlug(slugify(payload.slug || payload.name || ''));
  if (!payload.category || payload.category === '') payload.category = null;
  if (!payload.subCategory || payload.subCategory === '') payload.subCategory = null;
  if (payload.price !== undefined && payload.mrp !== undefined) {
    payload.discount = discountOf(payload.price, payload.mrp);
  }
  if (payload.keyFeatures && (!payload.highlights || !payload.highlights.length)) {
    payload.highlights = payload.keyFeatures;
  } else if (payload.highlights && (!payload.keyFeatures || !payload.keyFeatures.length)) {
    payload.keyFeatures = payload.highlights;
  }
  try {
    return await Product.create(payload);
  } catch (err) {
    throw toApiError(err);
  }
}

async function update(id, data = {}) {
  const payload = { ...data };
  delete payload._id;
  delete payload.isDeleted;
  delete payload.rating;
  delete payload.numReviews;

  try {
    const existing = await Product.findById(id).select('name slug stock variants price mrp isDeleted').lean();
    if (!existing || existing.isDeleted) throw new ApiError(404, 'Product not found');

    // Renaming keeps the product's URL; the slug changes only when it is edited on purpose.
    if (payload.slug !== undefined) {
      const wanted = slugify(payload.slug || payload.name || existing.name || '');
      payload.slug = wanted === existing.slug ? existing.slug : await uniqueSlug(wanted, id);
    }
    if (payload.category !== undefined && (!payload.category || payload.category === '')) {
      payload.category = null;
    }
    if (payload.subCategory !== undefined && (!payload.subCategory || payload.subCategory === '')) {
      payload.subCategory = null;
    }
    if (payload.price !== undefined || payload.mrp !== undefined) {
      payload.discount = discountOf(
        payload.price !== undefined ? payload.price : existing.price,
        payload.mrp !== undefined ? payload.mrp : existing.mrp
      );
    }
    if (payload.keyFeatures && (!payload.highlights || !payload.highlights.length)) {
      payload.highlights = payload.keyFeatures;
    } else if (payload.highlights && (!payload.keyFeatures || !payload.keyFeatures.length)) {
      payload.keyFeatures = payload.highlights;
    }

    const doc = await Product.findByIdAndUpdate(id, payload, { new: true, runValidators: true });
    if (!doc) throw new ApiError(404, 'Product not found');
    if (payload.stock !== undefined || Array.isArray(payload.variants)) {
      reportStockChange(existing, doc.toObject()).catch(() => {});
    }
    return doc;
  } catch (err) {
    throw toApiError(err);
  }
}

// Products that were ever ordered are archived (hidden everywhere, history kept);
// products nobody ordered are deleted.
async function remove(id) {
  try {
    const product = await Product.findById(id).select('_id isDeleted');
    if (!product || product.isDeleted) throw new ApiError(404, 'Product not found');

    const ordered = await Order.exists({ 'items.product': product._id });
    if (ordered) {
      await Product.updateOne({ _id: product._id }, { $set: { isActive: false, isDeleted: true } });
      return { _id: product._id, archived: true };
    }
    await Product.deleteOne({ _id: product._id });
    return { _id: product._id, archived: false };
  } catch (err) {
    throw toApiError(err);
  }
}

module.exports = { list, getByIdOrSlug, getFilterOptions, create, update, remove };
