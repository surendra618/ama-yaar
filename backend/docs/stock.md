# Stock

[← All docs](README.md)

Reserving and returning stock, and live prices.

- `getAvailableStock` and `resolveItemPrice` are the only rules for stock and price, used by both the cart and orders.
- `takeStock(lines)`: each line is taken in one step that checks the stock first (variant matched by size and colour, else product stock). It is all or nothing: if one line is short, the earlier ones are given back. `force: true` skips the check (used for a late payment on a reopened order).
- `returnStock(lines)` gives stock back.
- `wasStockDeducted(order)` uses `order.stockDeducted` on new orders. For older orders it infers: COD always took stock; online took it only after payment.
