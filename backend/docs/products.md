# Product listing and admin saves

[← All docs](README.md)

What the public sees, search and paging, and how saves and deletes work.

- **The public never sees inactive or archived products.** Admin views (`includeInactive`, `isActive=false`, `activeOnly=false`, `includeCounts`) need a valid admin login; an expired one gets 401 so the admin panel refreshes it (`adminViewGuard`).
- An unknown category or sub-category returns no products (it used to return all of them).
- Search and brand text are treated as plain text, not patterns. Page size is capped at 200, and a bad page number falls back to page 1.
- **create / update / remove report real errors** (409 duplicate, 400 invalid, 404 missing). They used to always say "saved".
- Slugs are made unique (`-2`, `-3`, …). **Renaming keeps the URL**; the slug changes only when it is edited.
- Changing only the price or only the MRP recalculates the discount.
- **Deleting** a product that has orders **archives** it (`isDeleted`, hidden everywhere). A product with no orders is deleted.
- Listing ratings come from approved reviews: `syncAllProductRatings` runs on server start, and reviews update them as they change.
