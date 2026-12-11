const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    items: [
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
        name: { type: String, required: true },
        image: { type: String },
        variant: { size: String, color: String },
        quantity: { type: Number, required: true, min: 1 },
        price: { type: Number, required: true },
        // GST is calculated on the full line price before coupon discount; netPaid records the discounted amount.
        hsnCode: { type: String },
        gstRate: { type: Number },
        taxableValue: { type: Number },
        taxAmount: { type: Number },
        // What the customer paid for this line (goods only, excluding delivery and fees).
        netPaid: { type: Number },
      },
    ],
    shippingAddress: {
      fullName: { type: String, required: true },
      phone: { type: String, required: true },
      line1: { type: String, required: true },
      line2: { type: String },
      city: { type: String, required: true },
      state: { type: String, required: true },
      pincode: { type: String, required: true },
      country: { type: String, default: 'India' },
      addressType: { type: String, default: 'Home' },
    },
    paymentInfo: {
      provider: { type: String, enum: ['razorpay', 'cashfree', 'cod', 'card', 'upi', 'netbanking'], default: 'cod' },
      paymentId: { type: String },
      method: { type: String, default: 'Cash on Delivery' },
      status: { type: String, enum: ['pending', 'paid', 'failed', 'refunded', 'refund_pending', 'cancelled'], default: 'pending' },
      // The Razorpay order this order is paid through, and its amount in paise.
      gatewayOrderId: { type: String, index: true },
      gatewayAmount: { type: Number },
      paidAt: { type: Date },
      refundId: { type: String },
      refundError: { type: String },
    },
    status: {
      type: String,
      enum: [
        'placed',
        'pending',
        'confirmed',
        'processing',
        'packed',
        'shipped',
        'out_for_delivery',
        'delivered',
        'cancelled',
        'returned',
        'refunded',
      ],
      default: 'placed',
    },
    statusHistory: [
      {
        status: { type: String, required: true },
        note: { type: String },
        at: { type: Date, default: Date.now },
      },
    ],
    subtotal: { type: Number, required: true },
    productDiscount: { type: Number, default: 0 },
    couponDiscount: { type: Number, default: 0 },
    couponCode: { type: String },
    autoOfferCode: { type: String },
    autoOfferTitle: { type: String },
    // True once this order has used up one of the coupon's uses (COD at placement, online after payment).
    couponCounted: { type: Boolean, default: false },
    // True while this order holds stock (taken when placed, given back when cancelled).
    // Not set on older orders: see wasStockDeducted() in product/stock.js.
    stockDeducted: { type: Boolean },
    deliveryCharge: { type: Number, default: 0 },
    platformFee: { type: Number, default: 0 },
    platformFeeLabel: { type: String, default: 'Platform fee' },
    tax: { type: Number, default: 0 },
    cgst: { type: Number, default: 0 },
    sgst: { type: Number, default: 0 },
    igst: { type: Number, default: 0 },
    cgstRate: { type: Number },
    sgstRate: { type: Number },
    igstRate: { type: Number },
    gstin: { type: String, default: '' },
    gstLegalName: { type: String, default: '' },
    gstLabel: { type: String, default: '' },
    gstInclusive: { type: Boolean, default: false },
    // Split of `tax`: GST on goods vs GST on delivery and platform fee.
    goodsTax: { type: Number },
    chargesTax: { type: Number },
    // Delivery and platform fee amounts include their GST (tax-inclusive mode).
    chargesInclusive: { type: Boolean },
    // Goods value after coupon and without GST: the base for creator commission.
    goodsValueExGst: { type: Number },
    // Money already given back (returns and cancellations), so nothing is refunded twice.
    refundedAmount: { type: Number, default: 0 },
    total: { type: Number, required: true },
    creatorRef: { type: String, uppercase: true, trim: true }, // creator referral code
    cancelReason: { type: String },
    estimatedDeliveryDate: { type: Date },
    trackingNumber: { type: String },
    shiprocket: {
      orderId: { type: Number },
      shipmentId: { type: Number },
      awbCode: { type: String },
      courierName: { type: String },
      courierId: { type: Number },
      status: { type: String },
      statusCode: { type: Number },
      trackingUrl: { type: String },
      labelUrl: { type: String },
      invoiceUrl: { type: String },
      manifestUrl: { type: String },
      pickupScheduledDate: { type: Date },
      pickupTokenNumber: { type: String },
      rtoAwb: { type: String },
      lastSyncedAt: { type: Date },
      errorMessage: { type: String },
    },
  },
  { timestamps: true }
);

// Auto-generate human-friendly orderNumber if not present
orderSchema.pre('save', function (next) {
  if (!this.orderNumber) {
    const randomSuffix = Math.floor(100000 + Math.random() * 900000);
    this.orderNumber = `AY-${Date.now().toString().slice(-4)}-${randomSuffix}`;
  }
  if (!this.estimatedDeliveryDate) {
    const est = new Date();
    est.setDate(est.getDate() + 4);
    this.estimatedDeliveryDate = est;
  }
  next();
});

module.exports = mongoose.model('Order', orderSchema);
