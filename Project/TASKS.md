# Build Plan: Online Store with Order Lifecycle

Order below is dependency order. Each phase ends with a check — don't move on til it passes.

## Phase 0 — Scaffold
- [x] Init repo (`git init`), root `.gitignore` (node_modules, .env, dist)
- [x] `backend/` with `src/{routes,services,data,middleware,config,tests}`
- [x] `frontend/` (Vite + React)
- [x] DB: MySQL (InnoDB engine — required for FK + row locking + transactions). Picked Knex as query/migration tool
- [x] `backend/.env.example` (DB url, JWT secret, port)
- **Check:** `npm run dev` in backend boots empty server, connects to DB, exits cleanly if DB down (no listen before DB connect — req #10 reliability). ✅ Verified: refused to listen on ECONNREFUSED; listens clean once DB reachable.

## Phase 1 — DB schema + migrations
- [x] Migration: users (id, email, password_hash, role, created_at)
- [x] Migration: products (id, name, price_paise int, stock int, ...)
- [x] Migration: orders (id, user_id FK, status, total_paise, created_at)
- [x] Migration: order_items (id, order_id FK, product_id FK, qty, price_paise)
- [x] Migration: order_status_history (id, order_id FK, status, reason, created_at) — append-only, no updated_at/update path
- [x] Migration: shipments (id, order_id FK, carrier, tracking_no, status)
- [x] Migration: refund_requests (id, order_id FK, amount_paise, status, reason, created_at)
- [x] Migration: policy_documents (id, key, value_json, version)
- [x] Migration: audit_logs (id, actor_id, action, entity_type, entity_id, payload_json, created_at) — append-only
- [x] Migration: idempotency_keys (key, operation, result_json, created_at)
- [x] Add FKs on every *_id column. Add indexes: orders.user_id, orders.status, order_items.order_id, audit_logs.entity_id
- **Check:** run migrations up/down clean on fresh DB. ✅ Verified up → rollback --all → up clean; applied to dev + test DBs.

## Phase 2 — Policy config + state machine (pure logic, no DB)
- [x] `config/policy.js`: cancellation window, refund window days, refund approval threshold paise, allowed status transitions map
- [x] `services/orderStateMachine.js`: transitions map, `canCancel(order)`, `canRefund(order, now)` — each returns `{allowed, reason}`
- [x] Unit tests: every transition pair (allowed + disallowed), cancel eligibility edge cases, refund window edge cases, threshold boundary
- **Check:** tests green, 100% branch cover on state machine. No DB needed yet — this is the core they said must stay backend-only and UI-independent. ✅ 81 tests pass, 100% stmt/branch/func/line coverage on orderStateMachine.js.

## Phase 3 — Data layer
- [x] One data module per table, plain functions, take `db` as param (DI, no global import)
- [x] Row locking helper for orders (`SELECT ... FOR UPDATE`) and conditional update (`UPDATE orders SET status=? WHERE id=? AND status=?` style)
- [x] Idempotency key store: get-or-create, atomic insert-if-absent
- **Check:** integration tests against real test DB (not mocked) for each data fn. ✅ 8 integration tests pass against store_test (MySQL), covering users/products/orders/order_items/history/shipments/refunds/audit_logs/idempotency, incl. conditional-update and stock-guard behavior.

## Phase 4 — Service layer (business actions)
- [x] `placeOrder(db, userId, items)` — tx: lock product rows, check stock, decrement stock, create order+items, status history, audit log
- [x] `cancelOrder(db, orderId, userId, idemKey)` — idempotency check first; tx: lock order, canCancel check, status update (conditional), history, audit log, restock
- [x] `requestRefund(db, orderId, userId, idemKey)` — idempotency check; tx: canRefund check, create refund_request, audit log
- [x] `approveRefund(db, refundId, adminId)` — tx: check threshold/role, update refund status, order status, history, audit log
- [x] `advanceStatus(db, orderId, newStatus, actorId)` — tx: validate transition against map, conditional update, history, audit log
- [x] All wrapped in DB transactions; rollback on any step failure
- **Check:** service tests incl. concurrency — two parallel cancelOrder calls on same order, two parallel placeOrder on last-stock-unit item, duplicate idempotency key calls (must return cached result, not re-run). ✅ 15 service tests pass incl. rollback-on-failure, no-oversell under concurrency, concurrent cancel/refund races (exactly one winner), duplicate idempotency key returns cached result, double-decide refused. Full suite 104/104 via `npm test` (now `jest --runInBand` — DB-backed suites can't run in parallel workers against one shared test DB).

## Phase 5 — Middleware
- [x] Auth middleware (JWT verify, attach user) — `requireAuth` + `signToken` in `middleware/auth.js`
- [x] Authorization middleware (role check) — `requireRole` in `middleware/authorize.js`. Ownership check (order.user_id === req.user.id) lives in the service layer (Phase 4), not here — ownership is per-resource business logic, not a generic gate.
- [x] Validation middleware (zod) — `middleware/validate.js`
- [x] Request logger — `middleware/requestLogger.js`
- [x] Centralized error handler → consistent `{error: {code, message}}` shape, business refusals carry `reason`; 500s hide internals — `middleware/errorHandler.js` + `notFoundHandler`. Added `middleware/asyncHandler.js` so async route rejections reach it (Express 4 doesn't do this natively).
- **Check:** unauthorized/cross-user access attempts return 403/404, never 500 or leaked data. ✅ 12 middleware tests pass (supertest): missing/invalid token → 401, wrong role → 403, validation failures → 400 with clear message, business/not-found errors surface their reason, unexpected errors hide internals behind 500. Full suite 116/116; server still boots clean.

## Phase 6 — REST routes (thin, call services only)
- [x] Auth: register, login (`routes/authRoutes.js` — register always forces role 'customer', ignoring any client-supplied role)
- [x] Products: list (paginated), detail (`routes/productRoutes.js`) — caching deferred to Phase 7
- [x] Cart/checkout: → calls placeOrder (`POST /api/orders`)
- [x] Orders: list (paginated), detail, status history, cancel, refund-request (`routes/orderRoutes.js`, all `requireAuth`, ownership enforced in service layer)
- [x] Admin: orders list/detail, advance-status, shipment view, refund list/approve/reject (`routes/adminRoutes.js` — staff+admin for order ops, admin-only for refund decisions)
- [x] Never accept price/status/eligibility from client body — always recompute server-side (routes only pass ids/qty/reason through; services own status/price/eligibility)
- **Check:** Postman/curl smoke test every endpoint, auth required where expected, admin-only blocked for customer role. ✅ 13 supertest HTTP integration tests (real DB, real app instance) cover this instead of manual curl: register/login, product list+detail, full customer order flow incl. missing-idempotency-key 400, cross-user 404, customer blocked from admin (403), staff blocked from refund decisions (403), full admin lifecycle to delivered+refunded. Full suite 129/129.

## Phase 7 — Caching
- [x] In-memory cache for product listing (`services/productCatalogCache.js`) — single-process demo scope; swap for Redis+pub/sub if ever multi-instance
- [x] Invalidate on stock change (placeOrder, cancelOrder call `invalidate()` after their transaction commits)
- **Check:** stale read test — update product, next GET reflects change immediately. ✅ 3 tests: proves read is cached (stale on purpose), proves `invalidate()` makes next read fresh, same for list. Full suite 132/132.

## Phase 8 — Frontend: customer
- [x] Auth pages (register/login), store JWT — `pages/LoginPage.jsx`, `RegisterPage.jsx`, `context/AuthContext.jsx` (localStorage)
- [x] Product list (paginated) + detail — `pages/ProductListPage.jsx`, `ProductDetailPage.jsx`
- [x] Cart (local state) + checkout — `context/CartContext.jsx` (localStorage), `pages/CartPage.jsx`, `CheckoutPage.jsx`
- [x] Orders list + detail + status timeline + tracking — `pages/OrdersPage.jsx`, `OrderDetailPage.jsx` (history + shipment)
- [x] Cancel button → calls API, shows backend reason if refused (idempotency key generated per click)
- [x] Refund request form → shows backend reason if refused
- [x] No client-side cancel/refund eligibility logic — button always enabled, backend decides
- **Check:** manually walk full customer flow in browser: signup → buy → cancel one order → refund another. ⚠️ No browser-automation tool available in this session, so verified via: (1) real HTTP golden-path smoke test against the live backend — register → checkout → view order (incl. shipment) → cancel, all succeeded; (2) production build clean (`vite build`); (3) dev server boots and serves transformed JSX with no compile errors. Not clicked through in an actual browser — do that once you have a moment, flag anything that looks off.

## Phase 9 — Frontend: admin
- [x] Admin login (role-gated) — reuses `LoginPage`/`AuthContext`; `components/AdminRoute.jsx` gates staff/admin only
- [x] Orders dashboard (paginated, status filter) + detail + status history — `pages/admin/AdminOrdersPage.jsx`, `AdminOrderDetailPage.jsx`
- [x] Advance status controls (pack/ship/deliver etc.) — select + reason form, backend validates the transition
- [x] Shipment view — shown on `AdminOrderDetailPage`
- [x] Refund queue, approve/reject with reason — `pages/admin/AdminRefundsPage.jsx`; staff see the queue read-only, decide buttons shown only for role `admin`
- **Check:** manual walkthrough of admin flow; non-admin blocked from routes. ⚠️ Same caveat as Phase 8 — no browser tool available, so verified via clean `vite build`, dev-server module transforms (200 on every new admin page), and the backend's own HTTP tests (Phase 6) which already exercise this exact admin lifecycle (advance → delivered → refund → approve, staff blocked from deciding, customer blocked from admin routes).

## Phase 10 — Seed data
- [x] Script: users (customer, staff, admin roles), products, orders in every status, orders near refund deadline, high-value order needing approval, matching shipments/refunds — `backend/seeds/001_seed.js`
- **Check:** seed runs clean on fresh DB, app boots on seeded data. ✅ Ran twice back-to-back (re-runnable, clears FK-safe before reseeding); verified all 8 order statuses present, 3 refund requests (1 pending-normal, 1 approved, 1 pending-high-value exceeding `REFUND_APPROVAL_THRESHOLD_PAISE`), 4 users across customer/staff/admin roles; server boots on seeded dev DB and login/product-list work against it. Full test suite still 132/132.

## Phase 11 — Full test pass (acceptance criteria)
- [x] Shipped order cancel blocked (UI + direct API) — `acceptance.test.js` AC1 (HTTP, 422 + clear reason); UI never special-cases this, just surfaces the same refusal
- [x] Double-submit cancel/refund → single execution (idempotency key) — `acceptance.test.js` AC2 (HTTP) + `services.test.js` (service-level, incl. refund)
- [x] Two concurrent conflicting requests same order → only one wins — `services.test.js` concurrent cancel/refund races
- [x] Cross-user order access blocked — `acceptance.test.js` AC4 (view + cancel both 404)
- [x] Every status change → history + audit log row — `acceptance.test.js` AC5 (checks both tables after place + 2 advances)
- [x] Every refusal → clear reason in response — `acceptance.test.js` AC6 + `middleware.test.js` errorHandler suite
- [x] Concurrent stock ops stay consistent (no oversell) — `services.test.js` "concurrent purchases cannot oversell the last units of stock"
- [x] Non-admin blocked from admin ops — `acceptance.test.js` AC8 (customer 403 on all admin routes) + `routes.test.js` (staff 403 on refund decide)
- [x] All services callable directly (no HTTP) — `acceptance.test.js` AC10 calls `placeOrder` with zero Express/HTTP involved
- **Check:** all boxes above pass as actual automated tests, not eyeballing. ✅ Full backend suite: **140/140 tests pass** across 7 files (orderStateMachine, data, services, middleware, routes, productCache, acceptance). Platform build complete per this task list.

## Notes
- Build strictly top-to-bottom. Don't start frontend before service layer tests pass — frontend has nothing real to call otherwise.
- Phase 4 concurrency tests are the riskiest part — budget real time there, not just happy path.
