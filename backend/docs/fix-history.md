# Fix history: December 2026 review

[← All docs](README.md)

Every bug fixed in the review, by area, so the reasons behind the code are not lost. Details of how each flow works now are in the feature docs.

## Creators (29)
- **Account takeover:** logged-out apply could set a password on someone else's account.
- **Applications:** logged-out apply could overwrite another person's application, including bank details. Applicants could set their own wallet, rates, codes or status.
- **Payouts:**
  - A payout below ₹500 removed the money but failed to save the payout.
  - An admin could process the same payout more than once (double pay or double refund).
  - Two payout requests at the same moment could spend the same balance.
- **Commission:**
  - A 0% rate became 10%.
  - The referral link never expired and was never cleared.
  - Creators earned commission on their own purchases.
  - Commission was booked for online orders that were never paid.
  - Returning one item reversed the whole commission.
  - A return after payout wasn't recovered.
  - The delivery check read the order before it was saved.
  - Attribution after payment read `order.coupon` instead of `order.couponCode`.
  - When link and coupon disagreed, the link creator was paid.
  - Parallel wallet updates overwrote each other.
- **Coupons:**
  - Coupon uses were counted for unpaid or cancelled orders.
  - The coupon wasn't checked again when the order was placed.
  - Suspended creators kept a working coupon.
  - A creator's coupon could take over a store coupon with the same code.
- **Other:**
  - Admins could set any creator status.
  - Duplicate creator codes caused errors.
  - The availability check revealed how an account signs in.
  - Bank details weren't checked.
  - Clicks could be inflated, and the conversion rate could go above 100%.
  - Names went into emails unescaped.
  - The dashboard got slow and wrote to the database on every load.
  - Admin wallet figures were stale.
- **Also fixed (already there):** cancelling COD orders always failed, because `paymentInfo.status` didn't allow `cancelled` or `refund_pending`. A repeated payment confirmation took stock twice.

## Orders, payments and products (34)
- **Payment:**
  - Fake `mock` payment IDs were accepted in production.
  - The payment amount came from the browser and wasn't tied to the order.
  - Test payments were the default.
  - The Razorpay webhook did nothing.
  - The success screen showed even when the payment wasn't confirmed.
  - Each retry made a new order.
  - Cancelling a paid order didn't refund it.
  - Payment records failed to save for card, UPI and netbanking.
- **Shiprocket:**
  - The webhook didn't check its token.
  - `RTO DELIVERED` counted as delivered.
  - Shiprocket status changes skipped stock, coupon and commission.
- **Order status:**
  - Admins could move orders anywhere (and ship unpaid ones).
  - The two ways of cancelling behaved differently.
  - Cancelling restored stock that was never taken, or restored it more than once.
  - Setting the same status again sent duplicate emails.
  - Superadmins were blocked.
- **Stock:**
  - Two buyers could buy the last unit.
  - Payload orders skipped the stock check.
  - The order ignored colour stock.
- **Cart and checkout:**
  - Cart prices went stale.
  - A deleted product blocked checkout.
  - Guest checkout attached orders to other accounts.
  - Any customer's saved address could be used.
- **Products:**
  - Product saves always reported success.
  - The public could see inactive products.
  - An unknown category showed all products.
  - Search text could cause errors or hang the database.
  - Page size wasn't limited.
  - The discount went stale when only the price changed.
  - Renaming broke the product URL.
  - Listing ratings were fake.
  - Hard deletes broke order history.
- **Other:** free delivery ignored the coupon. Leftover demo data was removed.
- **Also fixed (already there):** the cart ignored each product's GST rate, so the cart total differed from the order total.

## Calculations (15; items 13–14 left open)
- **GST:**
  - The slab was judged on the listed price, without the coupon and with GST.
  - Tax-inclusive mode added GST on top of delivery and the fee.
  - The platform-fee GST rate was fixed to the goods rate; now it's an admin setting.
  - Store state note added.
- **Displays:**
  - Receipt and admin breakdowns looked like GST was added twice.
  - "Selling price" included GST on charges.
  - Per-item HSN, rate and taxable value were missing.
  - MRP savings could go negative.
- **Refunds:**
  - Return refunds ignored the coupon and GST, and had no limit.
  - Return refunds never moved money.
  - Item refunds followed by a full refund paid twice.
- **Commission and revenue:**
  - Commission was paid on GST.
  - Revenue counted unpaid, returned and GST amounts.
  - The dashboard showed a fake "+100%".
- **Storefront cart:** the cart's quick recalculation in the browser ignored the coupon in its total and hard-coded ₹500 / ₹49.
