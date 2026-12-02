const bcrypt = require('bcrypt');
const { REFUND_WINDOW_DAYS, REFUND_APPROVAL_THRESHOLD_PAISE } = require('../src/config/policy');

const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (n) => new Date(Date.now() - n * DAY_MS);

// History chain leading to a final status. Terminal/branch statuses extend the happy path.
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

async function createOrder(knex, { userId, items, finalStatus, deliveredAt = null }) {
  const totalPaise = items.reduce((sum, i) => sum + i.pricePaise * i.qty, 0);
  const createdAt = deliveredAt || new Date();

  const [orderId] = await knex('orders').insert({
    user_id: userId,
    status: finalStatus,
    total_paise: totalPaise,
    created_at: createdAt,
    updated_at: new Date(),
  });

  for (const item of items) {
    await knex('order_items').insert({ order_id: orderId, product_id: item.productId, qty: item.qty, price_paise: item.pricePaise });
  }

  const chain = historyChainFor(finalStatus);
  let t = createdAt.getTime();
  for (const status of chain) {
    const isDelivered = status === 'delivered' && deliveredAt;
    await knex('order_status_history').insert({
      order_id: orderId,
      status,
      actor_id: userId,
      created_at: isDelivered ? deliveredAt : new Date(t),
    });
    t += 3600 * 1000;
  }

  await knex('shipments').insert({
    order_id: orderId,
    status: shipmentStatusFor(finalStatus),
    carrier: finalStatus === 'pending' || finalStatus === 'confirmed' ? null : 'DemoShip Logistics',
    tracking_no: finalStatus === 'pending' || finalStatus === 'confirmed' ? null : `TRK${orderId}00${finalStatus.length}`,
    created_at: createdAt,
    updated_at: new Date(),
  });

  await knex('audit_logs').insert({
    actor_id: userId,
    action: 'order.place',
    entity_type: 'order',
    entity_id: orderId,
    payload_json: JSON.stringify({ totalPaise, items }),
    created_at: createdAt,
  });

  return { orderId, totalPaise };
}

async function createRefundRequest(knex, { orderId, userId, adminId, amountPaise, reason, decision = null }) {
  const [refundId] = await knex('refund_requests').insert({
    order_id: orderId,
    amount_paise: amountPaise,
    reason,
    status: decision || 'pending',
    decided_by: decision ? adminId : null,
    decided_at: decision ? new Date() : null,
  });

  await knex('audit_logs').insert({
    actor_id: userId,
    action: 'refund.request',
    entity_type: 'refund_request',
    entity_id: refundId,
    payload_json: JSON.stringify({ orderId, amountPaise }),
  });

  if (decision) {
    await knex('audit_logs').insert({
      actor_id: adminId,
      action: `refund.${decision}`,
      entity_type: 'refund_request',
      entity_id: refundId,
      payload_json: JSON.stringify({ orderId }),
    });
  }

  return refundId;
}

exports.seed = async function seed(knex) {
  // clear in FK-safe order so this is re-runnable on a non-empty DB
  await knex('idempotency_keys').del();
  await knex('audit_logs').del();
  await knex('refund_requests').del();
  await knex('shipments').del();
  await knex('order_status_history').del();
  await knex('order_items').del();
  await knex('orders').del();
  await knex('products').del();
  await knex('policy_documents').del();
  await knex('users').del();

  const passwordHash = await bcrypt.hash('password123', 10);

  const [customer1Id] = await knex('users').insert({ email: 'customer@example.com', password_hash: passwordHash, role: 'customer' });
  const [customer2Id] = await knex('users').insert({ email: 'customer2@example.com', password_hash: passwordHash, role: 'customer' });
  const [staffId] = await knex('users').insert({ email: 'staff@example.com', password_hash: passwordHash, role: 'staff' });
  const [adminId] = await knex('users').insert({ email: 'admin@example.com', password_hash: passwordHash, role: 'admin' });

  const productSpecs = [
    { name: 'Wireless Mouse', description: 'Ergonomic wireless mouse', price_paise: 149900, stock: 50 },
    { name: 'Mechanical Keyboard', description: 'RGB mechanical keyboard', price_paise: 499900, stock: 30 },
    { name: '4K Monitor', description: '27-inch 4K monitor', price_paise: 2499900, stock: 10 }, // high-value item, triggers approval threshold alone
    { name: 'USB-C Hub', description: '7-in-1 USB-C hub', price_paise: 99900, stock: 100 },
    { name: 'Laptop Stand', description: 'Aluminum laptop stand', price_paise: 199900, stock: 40 },
  ];
  const productIds = [];
  for (const p of productSpecs) {
    const [id] = await knex('products').insert(p);
    productIds.push(id);
  }
  const [mouseId, keyboardId, monitorId, hubId, standId] = productIds;

  // one order per lifecycle status, plus the two special cases the acceptance criteria call out
  await createOrder(knex, { userId: customer1Id, items: [{ productId: mouseId, qty: 1, pricePaise: 149900 }], finalStatus: 'pending' });
  await createOrder(knex, { userId: customer1Id, items: [{ productId: hubId, qty: 2, pricePaise: 99900 }], finalStatus: 'confirmed' });
  await createOrder(knex, { userId: customer1Id, items: [{ productId: standId, qty: 1, pricePaise: 199900 }], finalStatus: 'packed' });
  await createOrder(knex, { userId: customer2Id, items: [{ productId: keyboardId, qty: 1, pricePaise: 499900 }], finalStatus: 'shipped' });
  await createOrder(knex, { userId: customer1Id, items: [{ productId: mouseId, qty: 1, pricePaise: 149900 }], finalStatus: 'cancelled' });

  // delivered recently — plenty of refund window left
  await createOrder(knex, {
    userId: customer2Id,
    items: [{ productId: hubId, qty: 1, pricePaise: 99900 }],
    finalStatus: 'delivered',
    deliveredAt: daysAgo(2),
  });

  // delivered close to the refund deadline (window is REFUND_WINDOW_DAYS days)
  await createOrder(knex, {
    userId: customer2Id,
    items: [{ productId: standId, qty: 1, pricePaise: 199900 }],
    finalStatus: 'delivered',
    deliveredAt: daysAgo(REFUND_WINDOW_DAYS - 1),
  });

  // delivered -> refund requested, below the approval threshold, still pending admin decision
  const normalRefundOrder = await createOrder(knex, {
    userId: customer1Id,
    items: [{ productId: mouseId, qty: 1, pricePaise: 149900 }],
    finalStatus: 'refund_requested',
    deliveredAt: daysAgo(1),
  });
  await createRefundRequest(knex, {
    orderId: normalRefundOrder.orderId,
    userId: customer1Id,
    adminId,
    amountPaise: normalRefundOrder.totalPaise,
    reason: 'Wrong color delivered',
  });

  // delivered -> refund requested -> refunded (already decided, approved)
  const resolvedRefundOrder = await createOrder(knex, {
    userId: customer2Id,
    items: [{ productId: keyboardId, qty: 1, pricePaise: 499900 }],
    finalStatus: 'refunded',
    deliveredAt: daysAgo(5),
  });
  await createRefundRequest(knex, {
    orderId: resolvedRefundOrder.orderId,
    userId: customer2Id,
    adminId,
    amountPaise: resolvedRefundOrder.totalPaise,
    reason: 'Item arrived damaged',
    decision: 'approved',
  });

  // high-value order, delivered -> refund requested, amount exceeds the approval threshold
  const highValueOrder = await createOrder(knex, {
    userId: customer1Id,
    items: [{ productId: monitorId, qty: 1, pricePaise: 2499900 }],
    finalStatus: 'refund_requested',
    deliveredAt: daysAgo(3),
  });
  if (highValueOrder.totalPaise < REFUND_APPROVAL_THRESHOLD_PAISE) {
    throw new Error('Seed data bug: high-value order must exceed REFUND_APPROVAL_THRESHOLD_PAISE');
  }
  await createRefundRequest(knex, {
    orderId: highValueOrder.orderId,
    userId: customer1Id,
    adminId,
    amountPaise: highValueOrder.totalPaise,
    reason: 'Screen has dead pixels — high value, needs admin sign-off',
  });

  console.log(`Seeded users: customer@example.com / customer2@example.com / staff@example.com / admin@example.com (password: password123)`);
  console.log(`Seeded ${productIds.length} products, 9 orders covering every status, 3 refund requests (1 pending-normal, 1 approved, 1 pending-high-value).`);
};
