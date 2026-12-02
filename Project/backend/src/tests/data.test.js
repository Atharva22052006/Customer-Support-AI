process.env.NODE_ENV = 'test';
require('dotenv').config();

const { createDb } = require('../config/db');
const usersData = require('../data/usersData');
const productsData = require('../data/productsData');
const ordersData = require('../data/ordersData');
const orderItemsData = require('../data/orderItemsData');
const historyData = require('../data/orderStatusHistoryData');
const shipmentsData = require('../data/shipmentsData');
const refundData = require('../data/refundRequestsData');
const auditData = require('../data/auditLogsData');
const idempotencyData = require('../data/idempotencyData');

let db;

beforeAll(() => {
  db = createDb();
});

afterAll(() => db.destroy());

// clean slate per test, respecting FK order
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

async function makeUser(overrides = {}) {
  return usersData.create(db, { email: 'u@test.com', passwordHash: 'hash', ...overrides });
}

async function makeProduct(overrides = {}) {
  return productsData.create(db, { name: 'Widget', pricePaise: 1000, stock: 5, ...overrides });
}

test('users: create + findByEmail + findById round trip', async () => {
  const user = await makeUser({ email: 'a@test.com' });
  expect(await usersData.findById(db, user.id)).toMatchObject({ email: 'a@test.com' });
  expect(await usersData.findByEmail(db, 'a@test.com')).toMatchObject({ id: user.id });
});

test('products: list and lock', async () => {
  await makeProduct({ name: 'A' });
  await makeProduct({ name: 'B' });
  const list = await productsData.list(db, { limit: 10, offset: 0 });
  expect(list).toHaveLength(2);
});

test('products: decrementStockIfAvailable fails when insufficient stock', async () => {
  const product = await makeProduct({ stock: 2 });
  await db.transaction(async (trx) => {
    await productsData.lockById(trx, product.id);
    const ok = await productsData.decrementStockIfAvailable(trx, product.id, 5);
    expect(ok).toBe(false);
  });
  const after = await productsData.findById(db, product.id);
  expect(after.stock).toBe(2);
});

test('products: decrementStockIfAvailable succeeds and persists', async () => {
  const product = await makeProduct({ stock: 5 });
  await db.transaction(async (trx) => {
    await productsData.lockById(trx, product.id);
    const ok = await productsData.decrementStockIfAvailable(trx, product.id, 3);
    expect(ok).toBe(true);
  });
  const after = await productsData.findById(db, product.id);
  expect(after.stock).toBe(2);
});

test('orders: create, findByIdForUser scoped to owner only', async () => {
  const user = await makeUser({ email: 'owner@test.com' });
  const other = await makeUser({ email: 'other@test.com' });
  const order = await db.transaction((trx) => ordersData.create(trx, { userId: user.id, totalPaise: 500 }));

  expect(await ordersData.findByIdForUser(db, order.id, user.id)).toMatchObject({ id: order.id });
  expect(await ordersData.findByIdForUser(db, order.id, other.id)).toBeUndefined();
});

test('orders: updateStatusConditional only succeeds when fromStatus matches', async () => {
  const user = await makeUser();
  const order = await db.transaction((trx) => ordersData.create(trx, { userId: user.id, totalPaise: 500 }));

  const wrongFrom = await db.transaction((trx) => ordersData.updateStatusConditional(trx, order.id, 'shipped', 'cancelled'));
  expect(wrongFrom).toBe(0);

  const rightFrom = await db.transaction((trx) => ordersData.updateStatusConditional(trx, order.id, 'pending', 'cancelled'));
  expect(rightFrom).toBe(1);

  const after = await ordersData.findById(db, order.id);
  expect(after.status).toBe('cancelled');
});

test('order_items + order_status_history + shipments + audit_logs + refund_requests wiring', async () => {
  const user = await makeUser();
  const product = await makeProduct();
  const order = await db.transaction((trx) => ordersData.create(trx, { userId: user.id, totalPaise: 1000 }));

  await db.transaction(async (trx) => {
    await orderItemsData.createMany(trx, order.id, [{ productId: product.id, qty: 1, pricePaise: 1000 }]);
    await historyData.append(trx, { orderId: order.id, status: 'pending', actorId: user.id });
    await shipmentsData.create(trx, { orderId: order.id });
    await auditData.append(trx, { actorId: user.id, action: 'order.create', entityType: 'order', entityId: order.id });
  });

  expect(await orderItemsData.listByOrder(db, order.id)).toHaveLength(1);
  expect(await historyData.listByOrder(db, order.id)).toHaveLength(1);
  expect(await shipmentsData.findByOrder(db, order.id)).toMatchObject({ status: 'pending' });
  expect(await auditData.listByEntity(db, 'order', order.id)).toHaveLength(1);

  const refund = await db.transaction((trx) => refundData.create(trx, { orderId: order.id, amountPaise: 1000 }));
  expect(refund.status).toBe('pending');

  const decided = await db.transaction((trx) => refundData.decideConditional(trx, refund.id, 'approved', user.id));
  expect(decided).toBe(1);

  const doubleDecide = await db.transaction((trx) => refundData.decideConditional(trx, refund.id, 'rejected', user.id));
  expect(doubleDecide).toBe(0); // already decided once, second decision is refused
});

test('idempotency: createIfAbsent is atomic insert-if-absent, saveResult persists', async () => {
  const first = await db.transaction((trx) => idempotencyData.createIfAbsent(trx, 'key-1', 'cancelOrder'));
  expect(first).toBe(true);

  const second = await db.transaction((trx) => idempotencyData.createIfAbsent(trx, 'key-1', 'cancelOrder'));
  expect(second).toBe(false); // duplicate key, not re-created

  await db.transaction((trx) => idempotencyData.saveResult(trx, 'key-1', { ok: true }));
  const stored = await idempotencyData.getByKey(db, 'key-1');
  expect(stored.result_json).toEqual({ ok: true }); // mysql2 auto-parses JSON columns
});
