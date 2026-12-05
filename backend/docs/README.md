# Backend docs: orders, payments, creators and money

How the AMA-YAAR backend handles orders, payments, stock, Shiprocket, products, GST, refunds and the creator program. Read the doc for an area before changing its code: most rules here exist because the old behaviour lost money or leaked data.

## Feature docs
| Doc | Covers |
|---|---|
| [orders.md](orders.md) | Placing an order, the one status-change function, allowed moves, cancelling |
| [payments.md](payments.md) | Razorpay steps, `markOrderPaid`, webhook, pending-payment job, refunds |
| [returns.md](returns.md) | Return requests, refund amounts and limits, item commission reversal |
| [creators.md](creators.md) | Applying, attribution, commission states and base, payouts |
| [gst.md](gst.md) | GST calculator, delivery and platform-fee GST, displays, admin settings |
| [revenue.md](revenue.md) | What counts as a sale, revenue after refunds, GST shown separately |
| [shiprocket.md](shiprocket.md) | Webhook token, courier status → order status |
| [stock.md](stock.md) | Reserving stock in one step, returning it, live prices |
| [products.md](products.md) | Public vs admin listing, search, saves, archiving, ratings |
| [fix-history.md](fix-history.md) | Every bug fixed in the December 2026 review |

## Where things live
| Area | Main files |
|---|---|
| Creator program | `src/modules/creator/creator.service.js`, `creator.model.js`, `creator.routes.js` |
| Order placement | `src/modules/order/order.service.js` (`createOrder`) |
| Order status changes (all of them) | `src/modules/order/orderStatus.js` (`changeOrderStatus`) |
| Money helpers for an order | `src/modules/order/orderMoney.js` (`itemPaidAmount`, `refundableRemaining`) |
| What counts as revenue | `src/modules/order/revenue.js` (`SALE_MATCH`, `IS_SALE`, `NET_REVENUE`) |
| Payments, refunds, Razorpay webhook | `src/modules/payment/payment.service.js` |
| Stock and live prices | `src/modules/product/stock.js` |
| GST calculation | `src/utils/gst.js` (identical copies in `frontend/src/utils/gst.js` and `admin/src/utils/gst.js`) |
| Cart | `src/modules/cart/cart.service.js` |
| Returns | `src/modules/returnRequest/returnRequest.service.js` |
| Shiprocket | `src/modules/shiprocket/shiprocket.service.js` |
| Product listing and admin saves | `src/modules/product/product.service.js`, `product.routes.js` |
| Background jobs | `src/jobs/creatorCommissions.js`, `src/jobs/pendingPayments.js`, `src/jobs/overdueOrders.js` |
| Admin settings (GST, delivery, fees, commission base) | `src/modules/setting/setting.model.js`, `setting.service.js`, admin `DeliverySettingsPage.jsx` |

## Roles
- `role('admin')` also lets `superadmin` through (`middlewares/role.middleware.js`).
- Owner checks in orders, returns, payments and Shiprocket treat `superadmin` as admin.

## Required configuration (production)
| Setting | Why |
|---|---|
| `NODE_ENV=production` **or** an explicit `PAYMENT_MODE` | Otherwise the server runs test payments |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Real payments, signature checks, refunds |
| `RAZORPAY_WEBHOOK_SECRET` plus a Razorpay dashboard webhook to `/api/v1/payments/webhook` (`payment.captured`, `order.paid`) | Confirm payments when the tab is closed |
| Shiprocket webhook token in admin settings, and the same token in Shiprocket's webhook settings | Otherwise courier updates are ignored |
| `trust proxy` = 1 (`app.js`) | Real visitor IP behind Railway's proxy (rate limits, click de-duplication) |
| Product HSN codes | Shown on invoices |

**One-time check:** the unique index on `CommissionTransaction.order` can't be created if production already has two commission records for the same order. Remove duplicates first.

## Background jobs
| Job | Every | Does |
|---|---|---|
| `startOverdueEmailJob` | daily | Overdue delivery digest (existing) |
| `startCommissionReleaseJob` | 1 h | Releases creator commissions whose window has ended |
| `startPendingPaymentJob` | 5 min | Confirms or closes unpaid online orders after 30 min |
| `syncAllProductRatings` | on start | Brings product ratings in line with approved reviews |

## Tests
Three end-to-end scripts run the real services against a throwaway in-memory MongoDB. Email, sockets and **all network calls** (Shiprocket, Razorpay) are switched off.
- `creator-flow.test.js`: 30 scenarios
- `order-payment-product.test.js`: 37 scenarios
- `calculations.test.js`: 16 scenarios

They were written in a temporary folder during the review. Move them into `backend/tests/` to keep them, then run them like this:
```
node tests/creator-flow.test.js /path/to/ama-yaar/backend
```
Any new test must block network calls the same way. An early run once reached the real Shiprocket API using the `.env` login; Shiprocket rejected the order, and nothing was created.

## Open decisions
1. **TDS on creator payouts** (194H). The suggested approach is an admin setting, off by default: collect PAN, record TDS per payout, and pay out the net amount.
2. **Creators' GST:** collect a GSTIN and add 18% GST to registered creators' commission.
3. **Restocking after RTO:** today an admin decides by hand; it could become automatic.
4. **Encrypting creator bank details** at rest.
