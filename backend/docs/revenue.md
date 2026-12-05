# Revenue figures

[← All docs](README.md)

What counts as a sale in the dashboard, order list and reports.

- A **sale** is a COD order, or an online order that is paid (or awaiting a refund), whose status isn't `cancelled`, `returned`, `refunded` or `pending`.
- **Revenue** = `total − refundedAmount` over sales. GST (`tax`) is reported separately (`gst`, `revenueExGst`).
- Used by:
  - the admin orders KPIs (`adminOrderKpis`)
  - the dashboard (`admin.service.js`: `totalRevenue`, `totalGst`, and the average over sales)
  - all of `report.service.js`
