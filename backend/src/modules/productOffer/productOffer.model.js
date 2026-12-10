const mongoose = require('mongoose');

const productOfferSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 80 },
    subtitle: { type: String, required: true, trim: true, maxlength: 140 },
    code: { type: String, required: true, uppercase: true, trim: true, maxlength: 40 },
    badgeText: { type: String, default: 'Auto Applied', trim: true, maxlength: 40 },
    showBadge: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

productOfferSchema.index({ isActive: 1, sortOrder: 1, createdAt: 1 });

module.exports = mongoose.model('ProductOffer', productOfferSchema);
