# GST, delivery and platform fee

[← All docs](README.md)

How GST is calculated, how it is shown, and the admin settings that control it.

**One calculator, three identical copies (backend, storefront, admin). Change all three together.** The test `calculations.test.js` and a `diff` check that they match.

## Steps
1. The coupon is spread across lines in proportion to their gross value. Each line's **net** = gross − its coupon share.
2. **Slab per line:**
   - Default `gstSlabBasis = net`: the value per piece is after the coupon.
   - With tax-inclusive prices, GST is taken out at the lower rate first; if the piece is still above the threshold, the higher rate applies. Example: ₹2,600 including 5% is ₹2,476, so 5%.
   - `gstSlabBasis = listed` judges the slab on the listed price per piece.
   - Product `gstTreatment`: `slab`, `fixed` (uses `gstRate`) or `exempt`.
3. **Supply type:**
   - Store state = customer state → CGST + SGST.
   - Other state → IGST.
   - Unknown → one combined amount.
4. **Delivery and platform fee:**
   - Taxed only if `gstOnDelivery` / `gstOnPlatformFee` is on.
   - The rate is the goods' weighted rate (`goods`) or a fixed rate (`gstDeliveryRate`, `gstPlatformFeeRate`).
   - In tax-inclusive mode they include their GST by default (`gstChargesInclusive`).
5. **Rounding:**
   - CGST and SGST are rounded separately; `tax` = their sum (or the IGST).
   - `chargesTax` = round(charges GST), and `goodsTax = tax − chargesTax`, so the parts always add up.
6. `taxAdded` = (exclusive goods ? goodsTax : 0) + (charges not inclusive ? chargesTax : 0).
7. Returns per line: `rate`, `taxableValue`, `taxAmount`, `netPaid`, plus `goodsValueExGst`.

## Displays
- **Checkout, cart and drawer:**
  - "Selling Price (incl. taxes)" = goods only (`sellingPriceInclTax`).
  - "GST on delivery & fees" gets its own line when it's added on top (`chargesTaxAdded`).
  - The checkout preview uses the selected address's state, the same as the server.
- **Receipt, customer order page and admin order page:**
  - `orderTaxSplit(order)` = GST added vs GST included, worked out from the stored totals (so older orders work too).
  - The listed lines always add up to the total; GST already inside prices shows as "Includes GST of ₹X".
  - The receipt shows HSN, GST %, and taxable value plus GST per item.

## Admin settings (Settings → Delivery → GST)
| Field | Default | Meaning |
|---|---|---|
| `gstPriceMode` | exclusive | Prices include GST, or GST is added on top |
| `gstStoreState` | Delhi | Registered GST state (used for CGST/SGST vs IGST) |
| `gstSlabThreshold`, rates | 2500, 5% / 18% | Apparel slab |
| `gstSlabBasis` | net | `net` (GST rule) or `listed` |
| `gstOnDelivery`, `gstOnPlatformFee` | on | Tax these charges at all |
| `gstDeliveryRateMode` / `gstDeliveryRate` | goods / 18 | Rate for delivery |
| `gstPlatformFeeRateMode` / `gstPlatformFeeRate` | goods / 18 | Rate for the platform fee (ask your CA: 18% if treated as your own service) |
| `gstChargesInclusive` | on | In tax-inclusive mode, delivery and fee include GST |
| `creatorCommissionBase` | excl_gst | Commission without or with GST |

Products have an **`hsnCode`** field (admin product form).
