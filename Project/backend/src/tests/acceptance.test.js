// Phase 11 — maps directly to the 10 acceptance criteria in TASKS.md. Criteria already fully
// proven by earlier test files are referenced rather than duplicated (route-layer tests add no
// concurrency-relevant logic over the service layer they call). New coverage here closes gaps:
// AC1 at the HTTP layer specifically, AC5's joint history+audit check, AC9 at the HTTP layer,
// and AC10's explicit no-HTTP service call.

process.env.NODE_ENV = 'test';
require('dotenv').config();

const request = require('supertest');
const { createDb } = require('../config/db');
const { createApp } = require('../app');
const usersData = require('../data/usersData');
const productsData = require('../data/productsData');
const { signToken } = require('../middleware/auth');
const { placeOrder } = require('../services/placeOrder');

let db;
let app;

beforeAll(() => {
  db = createDb();
  app = createApp(db);
});

afterAll(() => db.destroy());

beforeEach(async () => {
  await db('idempotency_keys').del();
  await db('audit_logs').del();
  await db('refund_requests').del();
  await db('shipments').del();
  await db('order_status_history').del();
  await db('order_items').del();
  await db('orders').del();
  await db('products').del();
  await db('users').del();
});

async function registerBuyer(email) {
  const res = await request(app).post('/api/auth/register').send({ email, password: 'password123' });
  return res.body.token;
}

async function makeAdmin() {
  const user = await usersData.create(db, { email: `admin${Math.random()}@test.com`, passwordHash: 'x', role: 'admin' });
  return signToken(user);
}

async function makeProduct(overrides = {}) {
  return productsData.create(db, { name: 'Widget', pricePaise: 1000, stock: 10, ...overrides });
}

async function advance(orderId, toStatus, adminToken) {
  return request(app).post(`/api/admin/orders/${orderId}/advance-status`).set('Authorization', `Bearer ${adminToken}`).send({ toStatus });
}

// AC1 — a shipped order cannot be cancelled, through a direct API request.
test('AC1: shipped order cancel is refused via HTTP with a clear reason', async () => {
  const token = await registerBuyer('ac1@test.com');
  const admin = await makeAdmin();
  const product = await makeProduct();
  const checkout = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`).send({ items: [{ productId: product.id, qty: 1 }] });
  const orderId = checkout.body.orderId;

  await advance(orderId, 'confirmed', admin);
  await advance(orderId, 'packed', admin);
  await advance(orderId, 'shipped', admin);

  const res = await request(app)
    .post(`/api/orders/${orderId}/cancel`)
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'ac1-key')
    .send({});

  expect(res.status).toBe(422);
  expect(res.body.error.message).toMatch(/cannot be cancelled/i);

  const after = await request(app).get(`/api/orders/${orderId}`).set('Authorization', `Bearer ${token}`);
  expect(after.body.order.status).toBe('shipped'); // unchanged
});

// AC2 — double-click/retry never executes twice. (service-level proof: services.test.js
// "duplicate idempotency key returns the original result without re-running")
test('AC2: retried cancel request with the same Idempotency-Key is a no-op the second time (HTTP)', async () => {
  const token = await registerBuyer('ac2@test.com');
  const product = await makeProduct({ stock: 5 });
  const checkout = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`).send({ items: [{ productId: product.id, qty: 2 }] });
  const orderId = checkout.body.orderId;

  const key = 'ac2-retry-key';
  const first = await request(app).post(`/api/orders/${orderId}/cancel`).set('Authorization', `Bearer ${token}`).set('Idempotency-Key', key).send({});
  const second = await request(app).post(`/api/orders/${orderId}/cancel`).set('Authorization', `Bearer ${token}`).set('Idempotency-Key', key).send({});

  expect(first.body).toEqual(second.body);
  expect((await productsData.findById(db, product.id)).stock).toBe(5); // restocked exactly once
});

// AC3 — two simultaneous conflicting requests cannot both succeed.
// (fully proven at the service level: services.test.js "two concurrent cancel/refund requests",
// "concurrent purchases cannot oversell". Route layer adds no logic beyond calling the service.)

// AC4 — a customer can never view or modify another customer's order.
test('AC4: cross-user access is refused as not-found, never leaks the order', async () => {
  const ownerToken = await registerBuyer('ac4-owner@test.com');
  const intruderToken = await registerBuyer('ac4-intruder@test.com');
  const product = await makeProduct();
  const checkout = await request(app).post('/api/orders').set('Authorization', `Bearer ${ownerToken}`).send({ items: [{ productId: product.id, qty: 1 }] });

  const viewRes = await request(app).get(`/api/orders/${checkout.body.orderId}`).set('Authorization', `Bearer ${intruderToken}`);
  expect(viewRes.status).toBe(404);

  const cancelRes = await request(app)
    .post(`/api/orders/${checkout.body.orderId}/cancel`)
    .set('Authorization', `Bearer ${intruderToken}`)
    .set('Idempotency-Key', 'ac4-key')
    .send({});
  expect(cancelRes.status).toBe(404);
});

// AC5 — every order status change is recorded in both order_status_history and audit_logs.
test('AC5: every status change produces both a history row and an audit log row', async () => {
  const token = await registerBuyer('ac5@test.com');
  const admin = await makeAdmin();
  const product = await makeProduct();
  const checkout = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`).send({ items: [{ productId: product.id, qty: 1 }] });
  const orderId = checkout.body.orderId;

  await advance(orderId, 'confirmed', admin);
  await advance(orderId, 'packed', admin);

  const history = await db('order_status_history').where({ order_id: orderId }).orderBy('id');
  expect(history.map((h) => h.status)).toEqual(['pending', 'confirmed', 'packed']);

  const auditRows = await db('audit_logs').where({ entity_type: 'order', entity_id: orderId }).orderBy('id');
  const auditActions = auditRows.map((a) => a.action);
  expect(auditActions).toContain('order.place');
  expect(auditActions).toContain('order.advanceStatus');
  expect(auditRows.length).toBeGreaterThanOrEqual(3); // place + 2 advances
});

// AC6 — every refused business operation returns a clear reason. (also covered by
// middleware.test.js errorHandler suite; this confirms it end to end through a real route)
test('AC6: a refused operation always carries a human-readable reason', async () => {
  const token = await registerBuyer('ac6@test.com');
  const product = await makeProduct({ stock: 1 });
  const checkout = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`).send({ items: [{ productId: product.id, qty: 5 }] });

  expect(checkout.status).toBe(422);
  expect(typeof checkout.body.error.message).toBe('string');
  expect(checkout.body.error.message.length).toBeGreaterThan(0);
});

// AC7 — stock and order changes stay consistent under concurrent requests.
// (fully proven at the service level: services.test.js "concurrent purchases cannot oversell".)

// AC8 — only authorized staff can perform administrative operations.
test('AC8: a plain customer is refused on every admin route', async () => {
  const token = await registerBuyer('ac8@test.com');
  const ordersRes = await request(app).get('/api/admin/orders').set('Authorization', `Bearer ${token}`);
  const refundsRes = await request(app).get('/api/admin/refunds').set('Authorization', `Bearer ${token}`);
  expect(ordersRes.status).toBe(403);
  expect(refundsRes.status).toBe(403);
});

// AC9 — all business rules are enforced by the backend, not trusted from the client.
test('AC9: an invalid status transition is refused by the backend even if a client requests it directly', async () => {
  const token = await registerBuyer('ac9@test.com');
  const admin = await makeAdmin();
  const product = await makeProduct();
  const checkout = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`).send({ items: [{ productId: product.id, qty: 1 }] });

  // order is 'pending' — jumping straight to 'delivered' is not a valid transition
  const res = await advance(checkout.body.orderId, 'delivered', admin);
  expect(res.status).toBe(422);
  expect(res.body.error.message).toMatch(/cannot move order/i);
});

// AC10 — all core business operations can be invoked independently of the frontend/HTTP.
test('AC10: placeOrder can be called directly as a service, with no HTTP/Express involved', async () => {
  const user = await usersData.create(db, { email: 'ac10@test.com', passwordHash: 'x', role: 'customer' });
  const product = await makeProduct({ stock: 3 });

  const result = await placeOrder(db, { userId: user.id, items: [{ productId: product.id, qty: 1 }] });

  expect(result.status).toBe('pending');
  expect((await productsData.findById(db, product.id)).stock).toBe(2);
});
