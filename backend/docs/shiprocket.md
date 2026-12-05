# Shiprocket

[← All docs](README.md)

Webhook security and courier status mapping.

- **Webhook** `POST /shiprocket/webhook`: the `x-api-key` header must equal the **webhook token** saved in admin settings. Without a token, webhooks are ignored; with a wrong one the response is 401.
- **Courier status → order status** (`mapShiprocketStatus`), checked in this order:
  1. `RTO` / `RETURN` → `returned`
  2. `CANCEL` → `cancelled`
  3. `UNDELIVERED` / `NOT DELIVERED` → no change
  4. `DELIVERED` → `delivered`
  5. `OUT FOR DELIVERY` / `OFD` → `out_for_delivery`
  6. `IN TRANSIT` / `SHIPPED` / `PICKED UP` → `shipped`
- Status changes from the webhook, tracking sync and manual shipping all go through `changeOrderStatus`.
- `createShiprocketOrder` refuses orders that are unpaid online, cancelled, returned or refunded. Online orders are pushed after payment.
