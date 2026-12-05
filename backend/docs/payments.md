# Payments (Razorpay)

[← All docs](README.md)

Test vs real mode, paying for an order, catching payments the browser never confirmed, and refunds.

## Test or real payments
`env.paymentMode`:
- The default is **`live` in production** and `fake` anywhere else.
- Set `PAYMENT_MODE=fake` only on purpose; a warning is logged if it is used in production.
- **Payment IDs never switch test mode on.** The old code treated any `order_mock_…` / `pay_mock_…` ID as paid, even in live mode.

## Steps
1. `POST /payments/create-order { orderId }` (login required, owner only).
   - The amount comes from **`order.total`**; any amount sent by the browser is ignored.
   - The server creates (or reuses) a Razorpay order and stores `paymentInfo.gatewayOrderId` and `gatewayAmount`.
2. The browser opens Razorpay.
3. `POST /payments/verify` (login required, owner only).
   - `razorpay_order_id` must equal this order's `gatewayOrderId`.
   - The HMAC signature is checked with `RAZORPAY_KEY_SECRET` (compared in constant time).
   - Then `markOrderPaid` runs.
4. If verify fails, the checkout shows "we could not confirm your payment yet…" and **no** success screen.

## `markOrderPaid` (`payment.service.js`): safe to call more than once
- Payment status changes to `paid` in a single database step, and only the first call does anything.
- The order goes to `confirmed`. If it had been closed before the payment arrived, it is **reopened** and its stock is taken again.
- Stock is taken if this order never held it; older orders only took stock after payment.
- One coupon use is counted (once per order).
- The payment record is marked success, and the cart is cleared (not for reopened orders).
- Then: receipt notice, emails, creator commission, admin notice, and Shiprocket push if auto-push is on.

## Payments the browser never confirmed
- **Webhook** `POST /payments/webhook`:
  - The signature is checked against the raw body with `RAZORPAY_WEBHOOK_SECRET`. Without that secret, webhooks are ignored with a warning.
  - Handles `payment.captured` and `order.paid`. The order is matched by `gatewayOrderId` and the amount must match, then `markOrderPaid` runs.
- **Job** `jobs/pendingPayments.js`, every 5 minutes:
  - Looks at online orders still `pending` after 30 minutes and asks Razorpay (`checkGatewayPayment`).
  - Captured payment → the order is confirmed.
  - Still processing → it waits, up to 24 hours.
  - Otherwise → the order is closed with `source: 'system'`, which frees its stock.

## Refunds
- `sendRefund(order, amount)`:
  - Online orders use the Razorpay refund API; test mode records a mock refund.
  - The amount must be ≤ `refundableRemaining(order)` (`total − refundedAmount`).
  - Adds to `order.refundedAmount`.
  - For COD it returns `{ manual: true }`; that money is paid back outside the gateway.
- `refundOrderPayment(order)` refunds what's left. It is used for cancelling and for the `refunded` status.
- Because of `refundedAmount`, **nothing is refunded twice**: a full refund after item returns only sends the rest.
