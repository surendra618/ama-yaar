const mongoose = require('mongoose');

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    discountType: { type: String, enum: ['percentage', 'fixed', 'freeDelivery'], required: true },
    discountValue: { type: Number, default: 0 },
    minOrderValue: { type: Number, default: 0 },
    maxDiscount: { type: Number },
    startDate: { type: Date, required: true },
    expiryDate: { type: Date, required: true },
    usageLimit: { type: Number, default: 0 },
    usedCount: { type: Number, default: 0 },
    // Per-user usage cap: 0 = unlimited per user, 1 = once per user.
    perUserLimit: { type: Number, min: 0 },
    // When true, only users with no prior non-cancelled orders can use this coupon.
    newUsersOnly: { type: Boolean, default: false },
    // When true, also match delivery/account phone numbers across accounts.
    restrictByPhone: { type: Boolean },
    isActive: { type: Boolean, default: true },
    // Set on creator audience coupons, so a store coupon is never taken over by a creator.
    creator: { type: mongoose.Schema.Types.ObjectId, ref: 'Creator' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Coupon', couponSchema);
