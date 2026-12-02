# Online Store — Order Lifecycle Platform

A full-stack demo store built for order lifecycle management (place → pack → ship → deliver →
cancel/refund), designed so the business logic is callable both from the REST API and directly
as plain functions — the latter is meant for a future AI customer-service agent to call without
going through HTTP at all.

## 1. Architecture

```
Project/
├── backend/            Express + MySQL (Knex) API
│   ├── src/
│   │   ├── config/     DB connection, business policy constants (policy.js)
│   │   ├── data/        One module per table — raw DB access, no business logic
│   │   ├── services/    Business actions (placeOrder, cancelOrder, requestRefund, ...)
│   │   ├── middleware/   auth, authorize, validate, requestLogger, errorHandler, asyncHandler
│   │   ├── routes/       Thin HTTP wrappers that call services — no logic of their own
│   │   ├── app.js        Express app wiring (middleware + routes)
│   │   ├── server.js     Entry point — connects to DB, then listens
│   │   └── tests/        Jest test suites (unit + integration, real test DB)
│   ├── migrations/      Knex schema migrations (run in order, define every table)
│   ├── seeds/            Small demo dataset (knex seed:run)
│   ├── scripts/          One-off scripts, e.g. bulkSeed.js (100k-row stress dataset)
│   └── knexfile.js       DB connection config per environment (development/test)
│
└── frontend/            React (Vite) SPA
    └── src/
        ├── pages/        Customer pages (products, cart, checkout, orders)
        ├── pages/admin/  Admin pages (orders dashboard, refunds)
        ├── context/      AuthContext (JWT + user), CartContext (localStorage cart)
        ├── components/   ProtectedRoute, AdminRoute (route guards)
        ├── api.js        Thin fetch wrapper, talks to the backend's /api/* routes
        └── App.jsx        Router + nav
```

**Layering rule the whole backend follows:** routes never contain business logic — they parse
the request, call a service function, and return its result. Services never talk to Express
(`req`/`res`) — they take plain arguments and a `db`/`trx` handle, so the exact same function
that a route calls can be called by a script, a test, or (later) an AI agent. Services never
trust the frontend for price, status, or eligibility — they always recompute those from the
database inside a transaction.

## 2. How to start it

You need MySQL running locally first (database `store_dev` for normal use, `store_test` for the
test suite — both created once, see §2.1). Then, two terminals:

**Backend** (http://localhost:4000):
```powershell
cd "C:\Users\Atharva Bhosale\Desktop\Customer service\Project\backend"
npm.cmd run dev
```

**Frontend** (http://localhost:5173 — open this in your browser):
```powershell
cd "C:\Users\Atharva Bhosale\Desktop\Customer service\Project\frontend"
npm.cmd run dev
```

> **Windows PowerShell note:** if `npm`/`npx` fail with *"running scripts is disabled on this
> system"*, either call `npm.cmd` / `npx.cmd` instead of the bare command (shown above), or run
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once to lift the restriction for your
> user account.

### 2.1 First-time database setup

```powershell
cd "C:\Users\Atharva Bhosale\Desktop\Customer service\Project\backend"
npx.cmd knex migrate:latest              # creates all tables in store_dev
npx.cmd knex migrate:latest --env test   # same, for store_test (used by `npm test`)
npx.cmd knex seed:run                    # loads a small, readable demo dataset
```

Backend config lives in `backend/.env` (copy `.env.example` if it's missing):
```
PORT=4000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=<your MySQL root password>
DB_NAME=store_dev
JWT_SECRET=<any random string>
```

## 3. What's stored where

Everything lives in one MySQL database (`store_dev` for normal use). Tables, in the order
they're created (matches FK dependency order):

| Table | What it holds |
|---|---|
| `users` | Accounts — email, bcrypt password hash, role (`customer` / `staff` / `admin`) |
| `products` | Catalog — name, description, `price_paise` (integer, smallest currency unit), `stock` |
| `orders` | One row per order — owner (`user_id`), current `status`, `total_paise` |
| `order_items` | Line items per order — product, qty, price *at the time of purchase* (never re-read from `products`) |
| `order_status_history` | **Append-only** log of every status an order has ever had — never updated or deleted, only inserted |
| `shipments` | One row per order — carrier, tracking number, shipment status |
| `refund_requests` | One row per refund request — amount, reason, status (`pending`/`approved`/`rejected`), who decided it |
| `policy_documents` | Versioned JSON policy documents (reserved for future use — not actively read by services yet) |
| `audit_logs` | **Append-only** record of every significant action (`order.place`, `order.cancel`, `refund.approve`, `auth.login`, ...) with who did it and when |
| `idempotency_keys` | One row per client-supplied `Idempotency-Key` on a cancel/refund request, with the cached result — makes retries/double-clicks safe |

Business rules that decide *whether* an action is allowed (cancel windows, refund windows,
refund approval threshold, valid status transitions) are centralized in
`backend/src/config/policy.js` — nothing in the frontend or routes re-implements them.

## 4. How to look at the data yourself

**MySQL command line:**
```powershell
mysql -u root -p
```
(password is whatever you set in `backend/.env`'s `DB_PASSWORD`). Then:
```sql
USE store_dev;
SHOW TABLES;
SELECT * FROM orders LIMIT 20;
SELECT * FROM users WHERE role != 'customer';
SELECT status, COUNT(*) FROM orders GROUP BY status;
```
Exit with `exit;`.

If `mysql` isn't on your PATH, find it with:
```powershell
Get-ChildItem "C:\Program Files\MySQL" -Recurse -Filter mysql.exe
```

**GUI option:** MySQL Workbench (usually bundled with the MySQL installer — check your Start
menu), or a free tool like HeidiSQL / DBeaver. Connect with host `127.0.0.1`, port `3306`, user
`root`, your password, database `store_dev`.

**Via the API** (no DB access needed): every piece of data is also reachable through the REST
API — see §6.

## 5. Login credentials (seeded accounts)

From `npx.cmd knex seed:run` (small demo set), password is `password123` for all:

| Email | Role |
|---|---|
| `customer@example.com` | customer |
| `customer2@example.com` | customer |
| `staff@example.com` | staff — can advance order status, cannot decide refunds |
| `admin@example.com` | admin — full access, can approve/reject refunds |

If you've instead run the bulk stress-test generator (§8), the same password works for
`customer0@bulk.test` ... `customer99899@bulk.test`, `staff0@bulk.test` ... `staff89@bulk.test`,
and `admin0@bulk.test` ... `admin9@bulk.test`.

Register your own account at any time via the frontend's Register page, or:
```powershell
curl -s -X POST http://localhost:4000/api/auth/register -H "Content-Type: application/json" -d "{\"email\":\"me@test.com\",\"password\":\"password123\"}"
```
(public registration always creates a `customer`-role account — staff/admin accounts are only
created by seeding or direct DB access, never self-service, by design).

## 6. REST API reference

Base URL: `http://localhost:4000/api`. Every error response has the shape
`{"error":{"code":"...","message":"..."}}` — the `message` is always a human-readable reason.

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/auth/register` | — | `{email, password}` → `{user, token}` |
| POST | `/auth/login` | — | `{email, password}` → `{user, token}` |
| GET | `/products?page=&limit=` | — | Paginated, cached (see §7) |
| GET | `/products/:id` | — | |
| POST | `/orders` | customer | Checkout. `{items: [{productId, qty}]}` |
| GET | `/orders?page=&limit=` | customer | Your own orders only |
| GET | `/orders/:id` | customer | Your own order only (404 otherwise, never 403 — doesn't reveal it exists) |
| GET | `/orders/:id/history` | customer | Status timeline |
| POST | `/orders/:id/cancel` | customer | Requires `Idempotency-Key` header |
| POST | `/orders/:id/refund-request` | customer | Requires `Idempotency-Key` header |
| GET | `/admin/orders?page=&limit=&status=` | staff/admin | All orders, filterable |
| GET | `/admin/orders/:id` | staff/admin | Full detail incl. shipment |
| POST | `/admin/orders/:id/advance-status` | staff/admin | `{toStatus, reason?}` |
| GET | `/admin/refunds?page=&limit=` | staff/admin | Pending refund queue |
| POST | `/admin/refunds/:id/decide` | admin only | `{decision: "approved"|"rejected", reason?}` |

Auth: send `Authorization: Bearer <token>` (token comes from register/login). Cancel/refund
routes additionally require an `Idempotency-Key` header (any unique string you generate per
attempt) — repeating the same key returns the original result instead of running it twice.

## 7. Caching

Product listing/detail reads go through an in-memory cache (`services/productCatalogCache.js`).
It's invalidated automatically whenever stock changes (order placed or cancelled). It's a single
in-process `Map` — fine for this one-instance demo; would need Redis if ever run as multiple
backend instances.

## 8. Generating test data

**Small, readable demo set** (4 users, 5 products, 9 orders covering every status):
```powershell
npx.cmd knex seed:run
```

**Large stress-test dataset** (100k users/products/orders) — ⚠️ **this wipes the tables above
first**:
```powershell
npm.cmd run bulk-seed
```
Takes under a minute. Pulls a real product catalog from a free API (DummyJSON) and fills the
rest synthetically. See `backend/scripts/bulkSeed.js` for exact counts and distribution, or
override scale for a quick dry run:
```powershell
$env:TOTAL_USERS=200; $env:TOTAL_PRODUCTS=50; $env:TOTAL_ORDERS=300; $env:TOTAL_LOGIN_EVENTS=100; node scripts/bulkSeed.js
```

## 9. Running the tests

```powershell
cd "C:\Users\Atharva Bhosale\Desktop\Customer service\Project\backend"
npm.cmd test
```
Runs the full Jest suite (140+ tests: state machine, data layer, services incl. concurrency,
middleware, HTTP routes, caching, and a dedicated acceptance-criteria file) against the real
`store_test` database — `--runInBand` because the DB-backed suites share one database and can't
run in parallel workers safely.

## 10. Project history / build order

This platform was built in phases, tracked in `TASKS.md` at the project root — it documents the
original build plan and what was verified at each step, if you want the full reasoning behind
any design decision.
