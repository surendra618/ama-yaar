# Orders

[← All docs](README.md)

Placing an order, order status changes and cancelling.

## Placing an order (`createOrder`)
1. **The customer must be signed in.** `POST /orders` uses `authenticate`. There is no guest checkout; it used to attach guest orders to other people's accounts by phone number.
2. **Payment provider** must be `cod` or `razorpay`.
3. **Address:** a saved address is looked up only among the customer's own addresses.
4. **Items:**
   - Come from the server cart. If the cart is empty, they come from `payload.items`, which is checked against the catalog.
   - Products that were deleted, made inactive or archived are removed from the cart, and the customer gets a clear message.
   - **Prices always come from the catalog right now** (`resolveItemPrice`). The price saved in the cart and any price sent by the browser are ignored.
   - Stock is checked with `getAvailableStock`, which matches size and colour.
5. **Coupon:** checked again at this moment (active, dates, usage limit, minimum order). A creator can't use their own coupon.
6. **Delivery:**
   - Free when goods after the coupon reach the threshold (`subtotal − coupon ≥ freeDeliveryThreshold`).
   - Also free when the delivery fee is off, or for a free-delivery coupon.
7. **Platform fee:** `computePlatformFee` (flat or percent) on goods after the coupon.
8. **GST:** `calculateGst` ([gst.md](gst.md)). Each order item stores `gstRate`, `taxableValue`, `taxAmount`, `netPaid` and `hsnCode`. The order stores `tax`, `goodsTax`, `chargesTax`, `chargesInclusive`, `goodsValueExGst` and the CGST/SGST/IGST split.
9. **Total** = `round(subtotal − coupon + delivery + platformFee + taxAdded)`. `taxAdded` is the GST added on top: 0 for amounts that already include GST.
10. **Online orders only:** the customer's earlier unpaid online orders are closed first, which frees their stock.
11. **Stock is reserved now for both COD and online** (`takeStock`). The check and the update happen in one database step, so the last unit can't be sold twice, and if one line is short the whole order is rolled back. The order gets `stockDeducted: true`.
12. **COD only:** one coupon use is claimed now, only while uses remain (`claimCouponUse`). Online orders claim it when the payment succeeds. The flag is `couponCounted`.
13. If saving the order fails, the stock and the coupon use are given back.
14. **COD only:** the cart is cleared, the creator commission is attributed, the customer and admins are notified, and the order goes to Shiprocket if auto-push is on.
15. **Online only:** none of the step 14 actions happen until payment succeeds ([payments.md](payments.md)).

## Order status: one function for every change
`changeOrderStatus(order, status, { note, source })` in `orderStatus.js` is the **only** place that changes status with side effects. It is used by:
- `updateStatus`, the admin "change status" action
- `cancelOrder`, by the customer or an admin
- the Shiprocket webhook and tracking sync (`source: 'shiprocket'`)
- manual shipping
- the pending-payment job (`source: 'system'`, which sends no customer notices)

**Allowed moves (`STATUS_FLOW`):**
```
pending / placed → confirmed, processing, packed, shipped, out_for_delivery, delivered, cancelled
confirmed        → processing, packed, shipped, out_for_delivery, delivered, cancelled
processing       → packed, shipped, out_for_delivery, delivered, cancelled
packed           → shipped, out_for_delivery, delivered, cancelled
shipped          → out_for_delivery, delivered, returned, cancelled
out_for_delivery → shipped, delivered, returned, cancelled
delivered        → returned, refunded
returned         → refunded
cancelled        → refunded
refunded         → (final)
```

**Rules:**
- Setting the same status again does nothing: no history entry and no emails.
- An unpaid online order can only be cancelled.
- Moves that aren't allowed are refused with a clear error. Shiprocket moves that don't fit are ignored instead of failing, because courier events can arrive late.

**What each status does:**

| To | What happens |
|---|---|
| `delivered` | COD is marked paid and the payment record is set to success. Then the creator commission is checked ([creators.md](creators.md)). |
| `cancelled` | Stock is given back once (an atomic claim on `stockDeducted`). The coupon use is given back. A paid order is refunded the rest of its payment (`refundOrderPayment`); an unpaid one gets payment status `cancelled`. The creator commission is reversed. The Shiprocket shipment is cancelled unless Shiprocket itself sent the cancel. |
| `returned` | A paid order gets `refund_pending` (an admin confirms the refund); an unpaid COD order gets `cancelled`. The commission is reversed. **Stock is not given back automatically**; check the goods first. |
| `refunded` | An online order is refunded what's left through Razorpay. For COD, the admin confirms the cash went back, and `refundedAmount = total`. The commission is reversed. |
| `confirmed` … `out_for_delivery` (by an admin) | Pushed to Shiprocket if it isn't there yet. |

Customer notices (in-app notification, email, socket events) are sent for every source except `system`.

## Cancelling
- A customer can cancel while the order is `placed`, `pending`, `confirmed` or `processing`.
- An admin can cancel at any point the flow allows.
- An order that is already cancelled can't be cancelled again.
