process.env.NODE_ENV = 'test';
require('dotenv').config();

const { createDb } = require('../config/db');
const usersData = require('../data/usersData');
const productsData = require('../data/productsData');
const ordersData = require('../data/ordersData');
const historyData = require('../data/orderStatusHistoryData');

const { placeOrder } = require('../services/placeOrder');
const { cancelOrder } = require('../services/cancelOrder');
const { requestRefund } = require('../services/requestRefund');
const { approveRefund } = require('../services/approveRefund');
const { advanceStatus } = require('../services/advanceStatus');

let db;

beforeAll(() => {
  db = createDb();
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

async function makeUser(overrides = {}) {
  return usersData.create(db, { email: `u${Date.now()}${Math.random()}@test.com`, passwordHash: 'hash', ...overrides });
}

async function makeProduct(overrides = {}) {
  return productsData.create(db, { name: 'Widget', pricePaise: 1000, stock: 5, ...overrides });
}

async function deliverOrder(order, actorId) {
  await advanceStatus(db, { orderId: order.orderId, toStatus: 'confirmed', actorId });
  await advanceStatus(db, { orderId: order.orderId, toStatus: 'packed', actorId });
  await advanceStatus(db, { orderId: order.orderId, toStatus: 'shipped', actorId });
  await advanceStatus(db, { orderId: order.orderId, toStatus: 'delivered', actorId });
}

describe('placeOrder', () => {
  test('creates order, decrements stock, writes history + audit log', async () => {
    const user = await makeUser();
    const product = await makeProduct({ stock: 5 });

    const result = await placeOrder(db, { userId: user.id, items: [{ productId: product.id, qty: 2 }] });

    expect(result.status).toBe('pending');
    expect(result.totalPaise).toBe(2000);

    const after = await productsData.findById(db, product.id);
    expect(after.stock).toBe(3);

    const history = await historyData.listByOrder(db, result.orderId);
    expect(history).toHaveLength(1);
    expect(history[0].status).toBe('pending');

    const auditRows = await db('audit_logs').where({ entity_type: 'order', entity_id: result.orderId });
    expect(auditRows).toHaveLength(1);
  });

  test('rolls back entirely when stock insufficient for one item in a multi-item order', async () => {
    const user = await makeUser();
    const plenty = await makeProduct({ stock: 10 });
    const scarce = await makeProduct({ stock: 1 });

    await expect(
      placeOrder(db, { userId: user.id, items: [{ productId: plenty.id, qty: 2 }, { productId: scarce.id, qty: 5 }] })
    ).rejects.toThrow(/Insufficient stock/);

    // plenty's stock must be unchanged — the whole transaction rolled back
    expect((await productsData.findById(db, plenty.id)).stock).toBe(10);
    expect((await productsData.findById(db, scarce.id)).stock).toBe(1);
    expect(await ordersData.listByUser(db, user.id)).toHaveLength(0);
  });

  test('concurrent purchases cannot oversell the last units of stock', async () => {
    const buyer1 = await makeUser();
    const buyer2 = await makeUser();
    const product = await makeProduct({ stock: 1 });

    const results = await Promise.allSettled([
      placeOrder(db, { userId: buyer1.id, items: [{ productId: product.id, qty: 1 }] }),
      placeOrder(db, { userId: buyer2.id, items: [{ productId: product.id, qty: 1 }] }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    expect((await productsData.findById(db, product.id)).stock).toBe(0);
  });
});

describe('cancelOrder', () => {
  test('cancels a pending order and restocks items', async () => {
    const user = await makeUser();
    const product = await makeProduct({ stock: 5 });
    const order = await placeOrder(db, { userId: user.id, items: [{ productId: product.id, qty: 2 }] });

    const result = await cancelOrder(db, { orderId: order.orderId, userId: user.id, idempotencyKey: 'cancel-1' });
    expect(result.status).toBe('cancelled');
    expect((await productsData.findById(db, product.id)).stock).toBe(5);
  });

  test('refuses to cancel a shipped order, with a clear reason', async () => {
    const user = await makeUser();
    const product = await makeProduct();
    const order = await placeOrder(db, { userId: user.id, items: [{ productId: product.id, qty: 1 }] });
    await advanceStatus(db, { orderId: order.orderId, toStatus: 'confirmed', actorId: user.id });
    await advanceStatus(db, { orderId: order.orderId, toStatus: 'packed', actorId: user.id });
    await advanceStatus(db, { orderId: order.orderId, toStatus: 'shipped', actorId: user.id });

    await expect(cancelOrder(db, { orderId: order.orderId, userId: user.id, idempotencyKey: 'cancel-2' })).rejects.toThrow(
      /cannot be cancelled/
    );
  });

  test('a user cannot cancel another user\'s order', async () => {
    const owner = await makeUser();
    const intruder = await makeUser();
    const product = await makeProduct();
    const order = await placeOrder(db, { userId: owner.id, items: [{ productId: product.id, qty: 1 }] });

    await expect(cancelOrder(db, { orderId: order.orderId, userId: intruder.id, idempotencyKey: 'cancel-3' })).rejects.toThrow(
      /not found/i
    );
  });

  test('duplicate idempotency key returns the original result without re-running', async () => {
    const user = await makeUser();
    const product = await makeProduct({ stock: 5 });
    const order = await placeOrder(db, { userId: user.id, items: [{ productId: product.id, qty: 1 }] });

    const first = await cancelOrder(db, { orderId: order.orderId, userId: user.id, idempotencyKey: 'dup-key' });
    const second = await cancelOrder(db, { orderId: order.orderId, userId: user.id, idempotencyKey: 'dup-key' });

    expect(second).toEqual(first);
    // stock restocked only once, not twice
    expect((await productsData.findById(db, product.id)).stock).toBe(5);
  });

  test('two concurrent cancel requests on the same order: only one succeeds', async () => {
    const user = await makeUser();
    const product = await makeProduct({ stock: 5 });
    const order = await placeOrder(db, { userId: user.id, items: [{ productId: product.id, qty: 1 }] });

    const results = await Promise.allSettled([
      cancelOrder(db, { orderId: order.orderId, userId: user.id, idempotencyKey: 'race-1' }),
      cancelOrder(db, { orderId: order.orderId, userId: user.id, idempotencyKey: 'race-2' }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    // restocked exactly once
    expect((await productsData.findById(db, product.id)).stock).toBe(5);
  });
});

describe('requestRefund + approveRefund', () => {
  test('requests and approves a refund on a delivered order', async () => {
    const user = await makeUser();
    const admin = await makeUser({ email: 'admin@test.com', role: 'admin' });
    const product = await makeProduct();
    const order = await placeOrder(db, { userId: user.id, items: [{ productId: product.id, qty: 1 }] });
    await deliverOrder(order, admin.id);

    const refund = await requestRefund(db, { orderId: order.orderId, userId: user.id, idempotencyKey: 'refund-1' });
    expect(refund.status).toBe('pending');

    const decision = await approveRefund(db, { refundId: refund.refundId, adminId: admin.id, decision: 'approved' });
    expect(decision.decision).toBe('approved');

    const finalOrder = await ordersData.findById(db, order.orderId);
    expect(finalOrder.status).toBe('refunded');
  });

  test('rejecting a refund reverts the order back to delivered', async () => {
    const user = await makeUser();
    const admin = await makeUser({ email: 'admin2@test.com', role: 'admin' });
    const product = await makeProduct();
    const order = await placeOrder(db, { userId: user.id, items: [{ productId: product.id, qty: 1 }] });
    await deliverOrder(order, admin.id);

    const refund = await requestRefund(db, { orderId: order.orderId, userId: user.id, idempotencyKey: 'refund-2' });
    await approveRefund(db, { refundId: refund.refundId, adminId: admin.id, decision: 'rejected' });

    const finalOrder = await ordersData.findById(db, order.orderId);
    expect(finalOrder.status).toBe('delivered');
  });

  test('refuses refund on a non-delivered order', async () => {
    const user = await makeUser();
    const product = await makeProduct();
    const order = await placeOrder(db, { userId: user.id, items: [{ productId: product.id, qty: 1 }] });

    await expect(requestRefund(db, { orderId: order.orderId, userId: user.id, idempotencyKey: 'refund-3' })).rejects.toThrow(
      /delivered/
    );
  });

  test('two concurrent refund requests on the same order: only one succeeds', async () => {
    const user = await makeUser();
    const admin = await makeUser({ email: 'admin3@test.com', role: 'admin' });
    const product = await makeProduct();
    const order = await placeOrder(db, { userId: user.id, items: [{ productId: product.id, qty: 1 }] });
    await deliverOrder(order, admin.id);

    const results = await Promise.allSettled([
      requestRefund(db, { orderId: order.orderId, userId: user.id, idempotencyKey: 'refund-race-1' }),
      requestRefund(db, { orderId: order.orderId, userId: user.id, idempotencyKey: 'refund-race-2' }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    expect(fulfilled).toHaveLength(1);
  });

  test('double-deciding the same refund request is refused on the second call', async () => {
    const user = await makeUser();
    const admin = await makeUser({ email: 'admin4@test.com', role: 'admin' });
    const product = await makeProduct();
    const order = await placeOrder(db, { userId: user.id, items: [{ productId: product.id, qty: 1 }] });
    await deliverOrder(order, admin.id);
    const refund = await requestRefund(db, { orderId: order.orderId, userId: user.id, idempotencyKey: 'refund-4' });

    await approveRefund(db, { refundId: refund.refundId, adminId: admin.id, decision: 'approved' });
    await expect(approveRefund(db, { refundId: refund.refundId, adminId: admin.id, decision: 'rejected' })).rejects.toThrow(
      /already decided/
    );
  });
});

describe('advanceStatus', () => {
  test('walks an order through confirmed -> packed -> shipped -> delivered', async () => {
    const user = await makeUser();
    const product = await makeProduct();
    const order = await placeOrder(db, { userId: user.id, items: [{ productId: product.id, qty: 1 }] });

    await advanceStatus(db, { orderId: order.orderId, toStatus: 'confirmed', actorId: user.id });
    // no shipment row exists yet (created elsewhere, e.g. admin dashboard) — advanceStatus must not throw on that
    await advanceStatus(db, { orderId: order.orderId, toStatus: 'packed', actorId: user.id });
    await advanceStatus(db, { orderId: order.orderId, toStatus: 'shipped', actorId: user.id });
    await advanceStatus(db, { orderId: order.orderId, toStatus: 'delivered', actorId: user.id });

    const finalOrder = await ordersData.findById(db, order.orderId);
    expect(finalOrder.status).toBe('delivered');

    const history = await historyData.listByOrder(db, order.orderId);
    expect(history.map((h) => h.status)).toEqual(['pending', 'confirmed', 'packed', 'shipped', 'delivered']);
  });

  test('refuses an invalid transition with a clear reason', async () => {
    const user = await makeUser();
    const product = await makeProduct();
    const order = await placeOrder(db, { userId: user.id, items: [{ productId: product.id, qty: 1 }] });

    await expect(advanceStatus(db, { orderId: order.orderId, toStatus: 'delivered', actorId: user.id })).rejects.toThrow(
      /Cannot move order/
    );
  });
});
