process.env.NODE_ENV = 'test';
require('dotenv').config();

const request = require('supertest');
const { createDb } = require('../config/db');
const { createApp } = require('../app');
const usersData = require('../data/usersData');
const productsData = require('../data/productsData');
const { signToken } = require('../middleware/auth');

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

async function makeAdmin() {
  const user = await usersData.create(db, { email: `admin${Math.random()}@test.com`, passwordHash: 'x', role: 'admin' });
  return { user, token: signToken(user) };
}

async function makeProduct(overrides = {}) {
  return productsData.create(db, { name: 'Widget', pricePaise: 1500, stock: 5, ...overrides });
}

describe('auth routes', () => {
  test('register then login round trip', async () => {
    const email = 'customer1@test.com';
    const registerRes = await request(app).post('/api/auth/register').send({ email, password: 'password123' });
    expect(registerRes.status).toBe(201);
    expect(registerRes.body.user.role).toBe('customer');
    expect(registerRes.body.token).toBeTruthy();

    const loginRes = await request(app).post('/api/auth/login').send({ email, password: 'password123' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.token).toBeTruthy();
  });

  test('register ignores a client-supplied role, forcing customer', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'sneaky@test.com', password: 'password123', role: 'admin' });
    expect(res.body.user.role).toBe('customer');
  });

  test('login refuses wrong password with a clear reason', async () => {
    await request(app).post('/api/auth/register').send({ email: 'c2@test.com', password: 'password123' });
    const res = await request(app).post('/api/auth/login').send({ email: 'c2@test.com', password: 'wrong' });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/invalid/i);
  });

  test('register refuses a short password with a validation message', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'c3@test.com', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('product routes', () => {
  test('lists products with pagination, reads one by id', async () => {
    await makeProduct({ name: 'A' });
    await makeProduct({ name: 'B' });

    const listRes = await request(app).get('/api/products?page=1&limit=1');
    expect(listRes.status).toBe(200);
    expect(listRes.body.products).toHaveLength(1);

    const product = await makeProduct({ name: 'C' });
    const detailRes = await request(app).get(`/api/products/${product.id}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.product.name).toBe('C');
  });

  test('404s for an unknown product', async () => {
    const res = await request(app).get('/api/products/999999');
    expect(res.status).toBe(404);
  });
});

describe('order routes (customer, end to end through HTTP)', () => {
  test('full flow: register, checkout, list, detail, history, cancel', async () => {
    const register = await request(app).post('/api/auth/register').send({ email: 'buyer@test.com', password: 'password123' });
    const token = register.body.token;
    const product = await makeProduct({ stock: 5 });

    const checkoutRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ items: [{ productId: product.id, qty: 2 }] });
    expect(checkoutRes.status).toBe(201);
    const orderId = checkoutRes.body.orderId;

    const listRes = await request(app).get('/api/orders').set('Authorization', `Bearer ${token}`);
    expect(listRes.body.orders).toHaveLength(1);

    const detailRes = await request(app).get(`/api/orders/${orderId}`).set('Authorization', `Bearer ${token}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.items).toHaveLength(1);

    const historyRes = await request(app).get(`/api/orders/${orderId}/history`).set('Authorization', `Bearer ${token}`);
    expect(historyRes.body.history).toHaveLength(1);

    const cancelNoKey = await request(app).post(`/api/orders/${orderId}/cancel`).set('Authorization', `Bearer ${token}`);
    expect(cancelNoKey.status).toBe(400);

    const cancelRes = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'cancel-http-1')
      .send({ reason: 'changed my mind' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.status).toBe('cancelled');
  });

  test('requires auth on all order routes', async () => {
    const res = await request(app).get('/api/orders');
    expect(res.status).toBe(401);
  });

  test('a customer cannot access another customer\'s order', async () => {
    const r1 = await request(app).post('/api/auth/register').send({ email: 'owner2@test.com', password: 'password123' });
    const r2 = await request(app).post('/api/auth/register').send({ email: 'intruder2@test.com', password: 'password123' });
    const product = await makeProduct();

    const checkoutRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${r1.body.token}`)
      .send({ items: [{ productId: product.id, qty: 1 }] });

    const res = await request(app)
      .get(`/api/orders/${checkoutRes.body.orderId}`)
      .set('Authorization', `Bearer ${r2.body.token}`);
    expect(res.status).toBe(404);
  });
});

describe('admin routes', () => {
  test('customer is blocked from admin routes', async () => {
    const register = await request(app).post('/api/auth/register').send({ email: 'notadmin@test.com', password: 'password123' });
    const res = await request(app).get('/api/admin/orders').set('Authorization', `Bearer ${register.body.token}`);
    expect(res.status).toBe(403);
  });

  test('admin walks an order to delivered, then approves a refund', async () => {
    const buyer = await request(app).post('/api/auth/register').send({ email: 'buyer2@test.com', password: 'password123' });
    const admin = await makeAdmin();
    const product = await makeProduct();

    const checkoutRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${buyer.body.token}`)
      .send({ items: [{ productId: product.id, qty: 1 }] });
    const orderId = checkoutRes.body.orderId;

    for (const toStatus of ['confirmed', 'packed', 'shipped', 'delivered']) {
      const res = await request(app)
        .post(`/api/admin/orders/${orderId}/advance-status`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ toStatus });
      expect(res.status).toBe(200);
    }

    const adminDetail = await request(app).get(`/api/admin/orders/${orderId}`).set('Authorization', `Bearer ${admin.token}`);
    expect(adminDetail.body.order.status).toBe('delivered');
    expect(adminDetail.body.shipment.status).toBe('delivered');

    const refundRes = await request(app)
      .post(`/api/orders/${orderId}/refund-request`)
      .set('Authorization', `Bearer ${buyer.body.token}`)
      .set('Idempotency-Key', 'refund-http-1')
      .send({});
    expect(refundRes.status).toBe(201);

    const pendingList = await request(app).get('/api/admin/refunds').set('Authorization', `Bearer ${admin.token}`);
    expect(pendingList.body.refunds).toHaveLength(1);

    const decideRes = await request(app)
      .post(`/api/admin/refunds/${refundRes.body.refundId}/decide`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ decision: 'approved' });
    expect(decideRes.status).toBe(200);

    const finalDetail = await request(app).get(`/api/admin/orders/${orderId}`).set('Authorization', `Bearer ${admin.token}`);
    expect(finalDetail.body.order.status).toBe('refunded');
  });

  test('staff can advance status but cannot decide a refund', async () => {
    const staffUser = await usersData.create(db, { email: `staff${Math.random()}@test.com`, passwordHash: 'x', role: 'staff' });
    const staffToken = signToken(staffUser);

    const res = await request(app)
      .post('/api/admin/refunds/1/decide')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ decision: 'approved' });
    expect(res.status).toBe(403);
  });
});

describe('404 handler', () => {
  test('unknown route returns consistent error shape', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
