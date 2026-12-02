// Bulk stress-test data generator. NOT part of `knex seed:run` — this is a separate,
// on-demand, heavy operation: run it yourself with `node scripts/bulkSeed.js`.
//
// WARNING: this TRUNCATES users/products/orders/order_items/order_status_history/
// shipments/refund_requests/audit_logs/idempotency_keys before loading ~100k rows per
// major entity. It will wipe whatever is in those tables now (including the Phase 10
// demo seed). Re-run `npx knex seed:run` afterward if you want the small demo dataset back.
//
// Speed: inserts go straight to the DB in chunked multi-row INSERTs, bypassing the
// service layer entirely (replaying 100k real HTTP requests would take hours). Order ids
// are assumed contiguous within a chunk — true because this script is the only writer
// while it runs.

require('dotenv').config();
const bcrypt = require('bcrypt');
const { createDb } = require('../src/config/db');
const { REFUND_WINDOW_DAYS, REFUND_APPROVAL_THRESHOLD_PAISE } = require('../src/config/policy');

// Overridable via env for a quick dry run, e.g. TOTAL_USERS=100 TOTAL_PRODUCTS=50 TOTAL_ORDERS=100 TOTAL_LOGIN_EVENTS=50 node scripts/bulkSeed.js
const TOTAL_USERS = Number(process.env.TOTAL_USERS) || 100000;
const STAFF_COUNT = Math.min(90, Math.floor(TOTAL_USERS * 0.0009) || 1);
const ADMIN_COUNT = Math.min(10, Math.floor(TOTAL_USERS * 0.0001) || 1);
const CUSTOMER_COUNT = TOTAL_USERS - STAFF_COUNT - ADMIN_COUNT;

const TOTAL_PRODUCTS = Number(process.env.TOTAL_PRODUCTS) || 100000;
const TOTAL_ORDERS = Number(process.env.TOTAL_ORDERS) || 100000;
const TOTAL_LOGIN_EVENTS = Number(process.env.TOTAL_LOGIN_EVENTS) || 100000;

const ORDER_CHUNK = 500;
const FLAT_CHUNK = 2000;

const STATUS_WEIGHTS = [
  ['pending', 15],
  ['confirmed', 10],
  ['packed', 10],
  ['shipped', 10],
  ['delivered', 25],
  ['cancelled', 15],
  ['refund_requested', 8],
  ['refunded', 7],
];

const REFUND_REASONS = [
  'Wrong item received',
  'Item arrived damaged',
  'No longer needed',
  'Changed my mind',
  'Better price found elsewhere',
  'Item did not match description',
  'Ordered by mistake',
];

const ADJECTIVES = ['Premium', 'Compact', 'Wireless', 'Portable', 'Rugged', 'Classic', 'Ultra', 'Pro', 'Eco', 'Smart'];
const MATERIALS = ['Steel', 'Aluminum', 'Carbon Fiber', 'Bamboo', 'Leather', 'Silicone', 'Titanium', 'Plastic'];
const NOUNS = ['Water Bottle', 'Backpack', 'Headphones', 'Charger', 'Lamp', 'Mug', 'Speaker', 'Keyboard', 'Chair', 'Notebook', 'Watch', 'Case'];

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick(arr) {
  return arr[randInt(0, arr.length - 1)];
}

function daysAgo(n) {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000);
}

function addDays(date, n) {
  return new Date(date.getTime() + n * 24 * 60 * 60 * 1000);
}

function pickWeighted(weights) {
  const total = weights.reduce((sum, [, w]) => sum + w, 0);
  let roll = Math.random() * total;
  for (const [value, w] of weights) {
    if (roll < w) return value;
    roll -= w;
  }
  return weights[weights.length - 1][0];
}

function historyChainFor(finalStatus) {
  const happyPath = ['pending', 'confirmed', 'packed', 'shipped', 'delivered'];
  if (finalStatus === 'cancelled') return ['pending', 'cancelled'];
  if (finalStatus === 'refund_requested') return [...happyPath, 'refund_requested'];
  if (finalStatus === 'refunded') return [...happyPath, 'refund_requested', 'refunded'];
  const idx = happyPath.indexOf(finalStatus);
  return idx >= 0 ? happyPath.slice(0, idx + 1) : [finalStatus];
}

function shipmentStatusFor(orderStatus) {
  if (orderStatus === 'packed') return 'packed';
  if (['shipped', 'refund_requested', 'refunded'].includes(orderStatus)) return 'shipped';
  if (orderStatus === 'delivered') return 'delivered';
  return 'pending';
}

async function fetchRealProducts() {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('https://dummyjson.com/products?limit=0', { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) throw new Error(`status ${res.status}`);
    const data = await res.json();
    return (data.products || []).map((p) => ({
      name: p.title,
      description: p.description || '',
      price_paise: Math.round((p.price || randInt(5, 500)) * 100),
      stock: randInt(0, 500),
    }));
  } catch (err) {
    console.log(`  (product API unavailable: ${err.message} — continuing with synthetic products only)`);
    return [];
  }
}

function syntheticProduct() {
  const name = `${pick(ADJECTIVES)} ${pick(MATERIALS)} ${pick(NOUNS)}`;
  return {
    name,
    description: `A ${name.toLowerCase()} for everyday use.`,
    price_paise: randInt(199, 999900),
    stock: randInt(0, 500),
  };
}

async function insertChunked(db, table, rows, chunkSize) {
  let firstId = null;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const [insertId] = await db(table).insert(chunk);
    if (firstId === null) firstId = insertId;
  }
  return firstId;
}

async function run() {
  const db = createDb();
  const start = Date.now();

  console.log('Clearing existing data (FK-safe order)...');
  await db('idempotency_keys').del();
  await db('audit_logs').del();
  await db('refund_requests').del();
  await db('shipments').del();
  await db('order_status_history').del();
  await db('order_items').del();
  await db('orders').del();
  await db('products').del();
  await db('users').del();

  // --- Users ---
  console.log(`Generating ${TOTAL_USERS} users...`);
  const passwordHash = await bcrypt.hash('password123', 10); // hashed once, reused — hashing 100k individually would take far too long
  const userRows = [];
  for (let i = 0; i < CUSTOMER_COUNT; i++) userRows.push({ email: `customer${i}@bulk.test`, password_hash: passwordHash, role: 'customer' });
  for (let i = 0; i < STAFF_COUNT; i++) userRows.push({ email: `staff${i}@bulk.test`, password_hash: passwordHash, role: 'staff' });
  for (let i = 0; i < ADMIN_COUNT; i++) userRows.push({ email: `admin${i}@bulk.test`, password_hash: passwordHash, role: 'admin' });
  const firstUserId = await insertChunked(db, 'users', userRows, FLAT_CHUNK);
  const firstCustomerId = firstUserId;
  const firstStaffId = firstUserId + CUSTOMER_COUNT;
  const firstAdminId = firstUserId + CUSTOMER_COUNT + STAFF_COUNT;
  console.log(`  done (${((Date.now() - start) / 1000).toFixed(1)}s elapsed)`);

  // --- Products ---
  console.log(`Fetching a real product catalog, then filling to ${TOTAL_PRODUCTS} with synthetic products...`);
  const realProducts = await fetchRealProducts();
  console.log(`  got ${realProducts.length} real products, generating ${TOTAL_PRODUCTS - realProducts.length} synthetic ones`);
  const productRows = realProducts.slice(0, TOTAL_PRODUCTS);
  while (productRows.length < TOTAL_PRODUCTS) productRows.push(syntheticProduct());
  const firstProductId = await insertChunked(db, 'products', productRows, FLAT_CHUNK);
  console.log(`  done (${((Date.now() - start) / 1000).toFixed(1)}s elapsed)`);

  // --- Orders + everything that hangs off an order ---
  console.log(`Generating ${TOTAL_ORDERS} orders (+ items, history, shipments, refunds, audit logs)...`);
  let cancelledCount = 0;
  let refundCount = 0;

  for (let chunkStart = 0; chunkStart < TOTAL_ORDERS; chunkStart += ORDER_CHUNK) {
    const chunkSize = Math.min(ORDER_CHUNK, TOTAL_ORDERS - chunkStart);
    const plans = [];

    for (let i = 0; i < chunkSize; i++) {
      const status = pickWeighted(STATUS_WEIGHTS);
      const userId = firstCustomerId + randInt(0, CUSTOMER_COUNT - 1);
      const itemCount = randInt(1, 4);
      const items = [];
      let totalPaise = 0;
      for (let k = 0; k < itemCount; k++) {
        const productId = firstProductId + randInt(0, TOTAL_PRODUCTS - 1);
        const qty = randInt(1, 3);
        const pricePaise = productRows[productId - firstProductId].price_paise;
        items.push({ productId, qty, pricePaise });
        totalPaise += pricePaise * qty;
      }

      const needsDelivery = ['delivered', 'refund_requested', 'refunded'].includes(status);
      const deliveredAt = needsDelivery ? daysAgo(randInt(0, 60)) : null; // mix of in-window and expired-window
      const createdAt = needsDelivery ? addDays(deliveredAt, -randInt(1, 7)) : daysAgo(randInt(0, 60));

      plans.push({ status, userId, items, totalPaise, createdAt, deliveredAt });
    }

    const orderRows = plans.map((p) => ({
      user_id: p.userId,
      status: p.status,
      total_paise: p.totalPaise,
      created_at: p.createdAt,
      updated_at: p.deliveredAt || p.createdAt,
    }));
    const firstOrderId = await insertChunked(db, 'orders', orderRows, ORDER_CHUNK);

    const itemRows = [];
    const historyRows = [];
    const shipmentRows = [];
    const auditRows = [];
    const refundPlans = []; // built after refund_requests insert, since we need refund ids

    plans.forEach((p, i) => {
      const orderId = firstOrderId + i;

      for (const item of p.items) {
        itemRows.push({ order_id: orderId, product_id: item.productId, qty: item.qty, price_paise: item.pricePaise });
      }

      const chain = historyChainFor(p.status);
      let t = p.createdAt.getTime();
      for (const histStatus of chain) {
        const isDelivered = histStatus === 'delivered' && p.deliveredAt;
        historyRows.push({ order_id: orderId, status: histStatus, actor_id: p.userId, created_at: isDelivered ? p.deliveredAt : new Date(t) });
        t += 3600 * 1000;
      }

      shipmentRows.push({
        order_id: orderId,
        status: shipmentStatusFor(p.status),
        carrier: p.status === 'pending' || p.status === 'confirmed' ? null : 'DemoShip Logistics',
        tracking_no: p.status === 'pending' || p.status === 'confirmed' ? null : `TRK${orderId}`,
        created_at: p.createdAt,
        updated_at: p.deliveredAt || p.createdAt,
      });

      auditRows.push({
        actor_id: p.userId,
        action: 'order.place',
        entity_type: 'order',
        entity_id: orderId,
        payload_json: JSON.stringify({ totalPaise: p.totalPaise }),
        created_at: p.createdAt,
      });
      if (p.status !== 'pending') {
        auditRows.push({
          actor_id: p.userId,
          action: p.status === 'cancelled' ? 'order.cancel' : 'order.advanceStatus',
          entity_type: 'order',
          entity_id: orderId,
          payload_json: JSON.stringify({ to: p.status }),
          created_at: p.deliveredAt || p.createdAt,
        });
        if (p.status === 'cancelled') cancelledCount++;
      }

      if (p.status === 'refund_requested' || p.status === 'refunded') {
        refundCount++;
        const amountPaise = Math.round(p.totalPaise * randInt(50, 100)) / 100;
        const decision = p.status === 'refunded' ? (Math.random() < 0.85 ? 'approved' : 'rejected') : null;
        refundPlans.push({
          orderId,
          userId: p.userId,
          amountPaise: Math.round(amountPaise),
          reason: pick(REFUND_REASONS),
          decision,
          requestedAt: addDays(p.deliveredAt, 1),
        });
      }
    });

    await insertChunked(db, 'order_items', itemRows, FLAT_CHUNK);
    await insertChunked(db, 'order_status_history', historyRows, FLAT_CHUNK);
    await insertChunked(db, 'shipments', shipmentRows, FLAT_CHUNK);
    await insertChunked(db, 'audit_logs', auditRows, FLAT_CHUNK);

    if (refundPlans.length > 0) {
      const refundRows = refundPlans.map((r) => ({
        order_id: r.orderId,
        amount_paise: r.amountPaise,
        reason: r.reason,
        status: r.decision || 'pending',
        decided_by: r.decision ? firstAdminId + randInt(0, ADMIN_COUNT - 1) : null,
        decided_at: r.decision ? addDays(r.requestedAt, randInt(1, 5)) : null,
        created_at: r.requestedAt,
      }));
      const firstRefundId = await insertChunked(db, 'refund_requests', refundRows, FLAT_CHUNK);

      const idempotencyRows = refundPlans.map((r, i) => ({
        key: `bulk-refund-${r.orderId}`,
        operation: 'requestRefund',
        result_json: JSON.stringify({ refundId: firstRefundId + i, orderId: r.orderId, status: 'pending' }),
        created_at: r.requestedAt,
      }));
      await insertChunked(db, 'idempotency_keys', idempotencyRows, FLAT_CHUNK);
    }

    const cancelIdemRows = plans
      .map((p, i) => ({ p, orderId: firstOrderId + i }))
      .filter(({ p }) => p.status === 'cancelled')
      .map(({ p, orderId }) => ({
        key: `bulk-cancel-${orderId}`,
        operation: 'cancelOrder',
        result_json: JSON.stringify({ orderId, status: 'cancelled' }),
        created_at: p.createdAt,
      }));
    if (cancelIdemRows.length > 0) await insertChunked(db, 'idempotency_keys', cancelIdemRows, FLAT_CHUNK);

    if ((chunkStart / ORDER_CHUNK) % 20 === 0) {
      console.log(`  ${chunkStart + chunkSize}/${TOTAL_ORDERS} orders (${((Date.now() - start) / 1000).toFixed(1)}s elapsed)`);
    }
  }
  console.log(`  done — ${cancelledCount} cancelled, ${refundCount} refund requests among them`);

  // --- Login events (audit logs, independent of orders) ---
  console.log(`Generating ${TOTAL_LOGIN_EVENTS} login audit log events...`);
  for (let chunkStart = 0; chunkStart < TOTAL_LOGIN_EVENTS; chunkStart += FLAT_CHUNK) {
    const chunkSize = Math.min(FLAT_CHUNK, TOTAL_LOGIN_EVENTS - chunkStart);
    const rows = [];
    for (let i = 0; i < chunkSize; i++) {
      const actorId = firstUserId + randInt(0, TOTAL_USERS - 1);
      rows.push({ actor_id: actorId, action: 'auth.login', entity_type: 'user', entity_id: actorId, created_at: daysAgo(randInt(0, 180)) });
    }
    await db('audit_logs').insert(rows);
  }
  console.log('  done');

  const totalSeconds = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\nFinished in ${totalSeconds}s.`);
  console.log(`Users: ${TOTAL_USERS} (${CUSTOMER_COUNT} customer / ${STAFF_COUNT} staff / ${ADMIN_COUNT} admin), password: password123`);
  console.log(`Products: ${TOTAL_PRODUCTS}. Orders: ${TOTAL_ORDERS} (${cancelledCount} cancelled, ${refundCount} refund requests). Login events: ${TOTAL_LOGIN_EVENTS}.`);
  console.log(`Refund approval threshold is ${REFUND_APPROVAL_THRESHOLD_PAISE} paise, window ${REFUND_WINDOW_DAYS} days — some generated orders fall on either side of both.`);

  await db.destroy();
}

run().catch((err) => {
  console.error('Bulk seed failed:', err);
  process.exit(1);
});
