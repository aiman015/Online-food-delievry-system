# Savoria v4 — Frontend + DBMS wiring

## Backend
- `backend/setup.sql` now contains **v3 schema + v4 DBMS extension** combined
  (1,059 lines). Includes new tables, views, UDFs, stored procedures, triggers,
  cursor demo, roles/DCL, soft-delete flags, and seed data.

## Frontend (cart / categories / riders)

### Cart
- Coupon input added to cart drawer footer (`index.html`, `owner-portal.html`
  share the same drawer markup).
- `applyCoupon()` validates against client-side `COUPONS` table that mirrors
  `sp_ApplyCoupon`:
  - `WELCOME10` — 10% off
  - `SAVE5` — $5 off, min $20
  - `VIP20` — 20% off, min $50
- Discount line + persisted `savoriaCoupon` in `localStorage`.

### Category filter
- Already present on the home page and per-restaurant menu — left as-is
  (dynamic pills generated from each restaurant's item categories).

### Rider management
- New **Riders** page in the Admin sidebar (`#admin` route in `owner-portal.html`).
- Add / activate / deactivate / remove riders with search by name, zone, vehicle.
- Riders seeded and persisted in `localStorage` under `savoriaRiders`
  (ready to swap for `/api/riders` once the backend exposes the v4 `Riders` table).

## Files touched
- `app.js` — state + cart coupon + rider CRUD + admGo patch
- `owner-portal.html` — Riders nav link + Riders section
- `backend/setup.sql` — combined v3 + v4 script
