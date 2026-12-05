# Creator program

[← All docs](README.md)

Applying, clicks and attribution, commission and payouts.

## Applying and approval
- **`POST /creators/apply` requires login.** The apply page already verifies the email by code. Without login, anyone could set a password on someone else's account.
- Applicants can only set their own profile fields (`TEXT_LIMITS` in `creator.service.js`). Wallet, rates, codes, status and metrics are ignored.
- Suspended creators can't re-apply.
- Creator and coupon codes are made unique (checked against creators and coupons).
- The availability check (`/creators/check`) only says an account exists; it never says how that account signs in. It is rate-limited.
- **Admin status:** only `under_review`, `approved`, `rejected` or `suspended`.
  - Approve → the audience coupon is created or turned on. The coupon stores `creator`, so a store coupon is never taken over.
  - Reject or suspend → the coupon is turned off.

## Clicks and attribution
- `/creators/track` is rate-limited and counts one click per visitor (IP + browser) per 30 minutes.
- The referral link is stored in the browser for **30 days**, last click wins, and it is cleared after an order (`frontend/src/features/creators/creatorPromo.js`).
- Attribution (`attributeOrderCommission`):
  - COD orders are attributed when placed; online orders after payment.
  - **The coupon wins over the link.**
  - **No commission on a creator's own purchases.** One commission per order (a unique index on `order`).
- **Commission base** (`commissionBaseFor`):
  - Default: the goods value after the coupon, **without GST** (`order.goodsValueExGst`).
  - Admin setting `creatorCommissionBase = incl_gst` pays on the value including GST.
  - Delivery and fees never earn commission.
- The rate is `creator.commissionRate`. 0% means 0; it used to become 10%.

## Commission states (`syncCommissionTransaction`)
- `pending` → `available` once the order is delivered **and** the return window has ended **and** no return is still open.
- Every wallet change uses `$inc`, so parallel updates can't overwrite each other. A transaction moves only if it is still in the state it was read in.
- **Cancel or return of the whole order** → full reversal. **Return of one item** → only that item's share is reversed (`reversedItems`, `reversedAmount`).
- **A reversal after payout** can push `wallet.available` below 0. The debt is taken from the creator's next earnings, and the dashboard explains it.
- Job `jobs/creatorCommissions.js` releases due commissions every hour. Opening the dashboard or asking for a payout also does.

## Payouts
- **Request:**
  - Amount ≥ the creator's `minPayoutAmount` (the model minimum is now 1, not 500).
  - The money is taken in one step (`findOneAndUpdate` with `wallet.available ≥ amount`).
  - If saving the payout fails, the money is put back.
- **Bank details are checked:** UPI format; account number 9–18 digits plus IFSC and holder name. They are stored as plain text, not encrypted.
- **Admin processing:**
  - Status moves follow `PAYOUT_TRANSITIONS`; `paid`, `rejected` and `failed` are final.
  - `paid` needs a UTR.
  - Applied once (the update checks the payout's current status).
  - Rejected or failed → the money goes back to `wallet.available`.
- **Not built yet (needs a decision):** TDS under 194H (2%, or 20% without PAN, over ₹20,000 a year), creator PAN and GSTIN, and GST on commission.
