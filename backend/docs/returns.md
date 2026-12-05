# Returns and refunds

[← All docs](README.md)

Return requests, refund amounts and real refunds.

- **On create**, the suggested `refundAmount` = what the customer paid for that item (`itemPaidAmount`: after its coupon share and with its GST), capped at what's still refundable.
- **On `refunded`:**
  - The amount (or the suggestion) must be > 0 and ≤ what's still refundable.
  - Online orders are refunded through Razorpay; if that fails the return is marked `failed` and an error is shown.
  - For COD, the refund is recorded as paid by hand.
  - `refundStatus: processed`, `refundId` saved, and `order.refundedAmount` increased.
  - When nothing is left, the order's payment becomes `refunded`.
  - Marking it `refunded` again sends nothing.
- **On `verified` or `refunded`:** only that item's share of the creator commission is taken back (`reverseOrderItemCommission`).
