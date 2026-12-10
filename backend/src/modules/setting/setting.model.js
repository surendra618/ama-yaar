const mongoose = require('mongoose');

const settingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },

    // 1. Delivery Charges Configuration
    deliveryCharge: { type: Number, default: 49, min: 0 },
    freeDeliveryThreshold: { type: Number, default: 500, min: 0 },
    isFreeDeliveryEnabled: { type: Boolean, default: true },
    isDeliveryFeeActive: { type: Boolean, default: true },
    estimatedDeliveryDays: { type: String, default: '2-4 business days' },

    // Platform fee charged on each order, on top of delivery and tax.
    platformFeeEnabled: { type: Boolean, default: false },
    platformFeeType: { type: String, enum: ['flat', 'percent'], default: 'flat' },
    platformFeeValue: { type: Number, default: 0, min: 0 },
    platformFeeLabel: { type: String, default: 'Platform fee' },

    // Indian GST. Apparel default: 5% up to the slab, 18% above it. Admin can turn pieces off.
    gstEnabled: { type: Boolean, default: true },
    gstPriceMode: { type: String, enum: ['exclusive', 'inclusive'], default: 'exclusive' },
    gstin: { type: String, default: '' },
    gstLegalName: { type: String, default: '' },
    gstStoreState: { type: String, default: 'Delhi' },
    gstSlabThreshold: { type: Number, default: 2500, min: 0 },
    gstRateUpto: { type: Number, default: 5, min: 0 },
    gstRateAbove: { type: Number, default: 18, min: 0 },
    gstCgstUpto: { type: Number, default: 2.5, min: 0 },
    gstSgstUpto: { type: Number, default: 2.5, min: 0 },
    gstIgstUpto: { type: Number, default: 5, min: 0 },
    gstCgstAbove: { type: Number, default: 9, min: 0 },
    gstSgstAbove: { type: Number, default: 9, min: 0 },
    gstIgstAbove: { type: Number, default: 18, min: 0 },
    gstOnDelivery: { type: Boolean, default: true },
    gstOnPlatformFee: { type: Boolean, default: true },
    // 'net' = slab judged on value per piece after discount and without GST (GST rules); 'listed' = listed price.
    gstSlabBasis: { type: String, enum: ['net', 'listed'], default: 'net' },
    // Tax-inclusive mode: delivery and platform fee amounts include their GST (true) or GST is added on top.
    gstChargesInclusive: { type: Boolean, default: true },
    // GST rate on delivery / platform fee: the order's goods rate, or a fixed rate.
    gstDeliveryRateMode: { type: String, enum: ['goods', 'fixed'], default: 'goods' },
    gstDeliveryRate: { type: Number, default: 18, min: 0, max: 100 },
    gstPlatformFeeRateMode: { type: String, enum: ['goods', 'fixed'], default: 'goods' },
    gstPlatformFeeRate: { type: Number, default: 18, min: 0, max: 100 },

    // Creator commission is calculated on the goods value without GST ('excl_gst') or including it.
    creatorCommissionBase: { type: String, enum: ['excl_gst', 'incl_gst'], default: 'excl_gst' },

    // 2. Exchange Policy & Charges Configuration
    exchangePolicyEnabled: { type: Boolean, default: true },
    exchangeDays: { type: Number, default: 7, min: 0 },
    exchangeCharge: { type: Number, default: 0, min: 0 },
    isExchangeFree: { type: Boolean, default: true },
    exchangePolicyText: {
      type: String,
      default:
        'Hassle-free 7-day doorstep exchange & return. Items must be in original condition, unworn, unwashed with original brand tags attached.',
    },
    returnPolicyText: {
      type: String,
      default:
        'Easy returns within 7 days of delivery. Refunds are credited to the original payment mode or store credit within 24-48 hours after quality check.',
    },

    // 3. Product Description & Details Specifications Defaults
    defaultFabric: { type: String, default: '100% Super Combed Terry Cotton' },
    defaultGsm: { type: String, default: '380 GSM Heavyweight Fabric' },
    defaultFit: { type: String, default: 'Oversized Streetwear Fit, Dropped Shoulder' },
    defaultCare: {
      type: String,
      default: 'Machine wash cold inside out with similar colors. Do not iron directly on print. Tumble dry low.',
    },
    defaultCountryOfOrigin: { type: String, default: 'India' },
    defaultStylingTip: {
      type: String,
      default:
        'Complete the look with our Black Rugged Jeans or Cargo Pants and clean white sneakers for an effortless street vibe.',
    },
    defaultWhatsOnPrint: {
      type: String,
      default: 'High-density puff and screen print with reinforced twin needle stitching.',
    },

    // 4. Shiprocket Logistics Integration
    shiprocketEnabled: { type: Boolean, default: false },
    shiprocketEmail: { type: String, default: '' },
    shiprocketPassword: { type: String, default: '' },
    shiprocketToken: { type: String, default: '' },
    shiprocketPickupLocation: { type: String, default: 'Primary' },
    shiprocketSenderPincode: { type: String, default: '110001' },
    shiprocketAutoCreateOrder: { type: Boolean, default: false },
    shiprocketAutoGenerateAwb: { type: Boolean, default: false },
    defaultPackageWeight: { type: Number, default: 0.5, min: 0.05 },
    defaultPackageLength: { type: Number, default: 25, min: 1 },
    defaultPackageBreadth: { type: Number, default: 20, min: 1 },
    defaultPackageHeight: { type: Number, default: 5, min: 1 },
    shiprocketWebhookSecret: { type: String, default: '' },

    // 5. Admin Email & In-App Notification Preferences
    notifyNewUser: { type: Boolean, default: true },
    notifyNewOrder: { type: Boolean, default: true },
    notifyOrderCancelled: { type: Boolean, default: true },
    notifyNewReturn: { type: Boolean, default: true },
    notifyNewContact: { type: Boolean, default: true },
    notifyLowStock: { type: Boolean, default: true },
    // Units at or below this count are low stock (dashboard, product filter, and alerts).
    lowStockThreshold: { type: Number, default: 10, min: 0 },
    notifyAdminEmails: { type: [String], default: [] },
    lastOverdueEmailOn: { type: String, default: '' },

    // 6. Customer Automated Email Preferences
    customerWelcomeEmail: { type: Boolean, default: true },
    customerOrderConfirmationEmail: { type: Boolean, default: true },
    customerOrderStatusEmail: { type: Boolean, default: true },

    // 6b. Storefront Authentication Preferences
    phoneLoginEnabled: { type: Boolean, default: true },
    productOffersSeeded: { type: Boolean, default: false },

    // 7. Storefront Contact & Support Info
    contactPhone: { type: String, default: '+91 98765 43210 / +91 88000 11223' },
    contactPhoneHours: { type: String, default: 'Available Mon – Sat, 10:00 AM to 7:00 PM IST' },
    contactEmail: { type: String, default: 'support@amayaan.in' },
    contactEmailNote: { type: String, default: 'We respond to all customer emails within 24 hours.' },
    contactAddress: {
      type: String,
      default: 'AMA YAAR Apparel HQ, Plot 42, Fashion Hub Complex, Okhla Phase III, New Delhi, India 110020',
    },
    contactHours: { type: String, default: 'Monday – Saturday: 10:00 AM – 7:00 PM IST' },
    contactHoursNote: { type: String, default: 'Sunday: Closed for drop processing & maintenance' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Setting', settingSchema);
