const { z } = require('zod');

const DISCOUNT_TYPES = ['percentage', 'fixed', 'freeDelivery'];

const optionalNonNegNumber = (label) =>
  z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z
      .number({ invalid_type_error: `${label} must be a valid number` })
      .finite(`${label} must be a valid number`)
      .min(0, `${label} cannot be negative`)
      .optional()
  );

const optionalNonNegInt = (label) =>
  z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z
      .number({ invalid_type_error: `${label} must be a valid integer` })
      .int(`${label} must be a whole number`)
      .min(0, `${label} cannot be negative`)
      .optional()
  );

const dateField = (label) =>
  z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : new Date(v)),
    z.date({ invalid_type_error: `${label} must be a valid date` })
  );

const createBodySchema = z
  .object({
    code: z.string({ required_error: 'Coupon code is required' }).trim().min(1, 'Coupon code is required').max(40),
    discountType: z.enum(DISCOUNT_TYPES, {
      errorMap: () => ({ message: 'Discount type must be percentage, fixed, or freeDelivery' }),
    }),
    discountValue: optionalNonNegNumber('Discount value').default(0),
    minOrderValue: optionalNonNegNumber('Minimum order value').default(0),
    maxDiscount: optionalNonNegNumber('Max discount'),
    startDate: dateField('Start date'),
    expiryDate: dateField('Expiry date'),
    usageLimit: optionalNonNegInt('Usage limit').default(0),
    perUserLimit: optionalNonNegInt('Per-user limit').default(0),
    newUsersOnly: z.boolean().optional(),
    restrictByPhone: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .passthrough()
  .superRefine((data, ctx) => {
    if (data.discountType === 'percentage' && data.discountValue > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discountValue'],
        message: 'Percentage discount must be between 0 and 100',
      });
    }
    if (data.expiryDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiryDate'],
        message: 'Expiry date must be on or after start date',
      });
    }
  });

const updateBodySchema = z
  .object({
    code: z.string().trim().min(1, 'Coupon code cannot be empty').max(40).optional(),
    discountType: z
      .enum(DISCOUNT_TYPES, {
        errorMap: () => ({ message: 'Discount type must be percentage, fixed, or freeDelivery' }),
      })
      .optional(),
    discountValue: optionalNonNegNumber('Discount value'),
    minOrderValue: optionalNonNegNumber('Minimum order value'),
    maxDiscount: optionalNonNegNumber('Max discount'),
    startDate: dateField('Start date').optional(),
    expiryDate: dateField('Expiry date').optional(),
    usageLimit: optionalNonNegInt('Usage limit'),
    perUserLimit: optionalNonNegInt('Per-user limit'),
    newUsersOnly: z.boolean().optional(),
    restrictByPhone: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .passthrough()
  .superRefine((data, ctx) => {
    if (data.discountType === 'percentage' && data.discountValue !== undefined && data.discountValue > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discountValue'],
        message: 'Percentage discount must be between 0 and 100',
      });
    }
    if (data.startDate && data.expiryDate && data.expiryDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiryDate'],
        message: 'Expiry date must be on or after start date',
      });
    }
  });

const createSchema = z.object({
  body: createBodySchema,
});

const updateSchema = z.object({
  body: updateBodySchema,
  params: z.object({ id: z.string().min(1) }),
});

const validateCouponSchema = z.object({
  body: z.object({
    code: z.string({ required_error: 'Coupon code is required' }).trim().min(1, 'Coupon code is required'),
    cartTotal: optionalNonNegNumber('Cart total').default(0),
    phone: z.string().trim().optional(),
  }),
});

module.exports = { createSchema, updateSchema, validateCouponSchema };
