const productsData = require('../data/productsData');
const ordersData = require('../data/ordersData');
const orderItemsData = require('../data/orderItemsData');
const historyData = require('../data/orderStatusHistoryData');
const shipmentsData = require('../data/shipmentsData');
const auditData = require('../data/auditLogsData');
const productCache = require('./productCatalogCache');
const { BusinessError, NotFoundError } = require('./errors');

// items: [{ productId, qty }]
async function placeOrder(db, { userId, items }) {
  if (!items || items.length === 0) {
    throw new BusinessError('Order must contain at least one item');
  }

  return db.transaction(async (trx) => {
    let totalPaise = 0;
    const lineItems = [];

    // lock rows in a stable order (by productId) to avoid deadlocks between concurrent orders
    const sortedItems = [...items].sort((a, b) => a.productId - b.productId);

    for (const { productId, qty } of sortedItems) {
      const product = await productsData.lockById(trx, productId);
      if (!product) throw new NotFoundError(`Product ${productId} not found`);

      const ok = await productsData.decrementStockIfAvailable(trx, productId, qty);
      if (!ok) throw new BusinessError(`Insufficient stock for product '${product.name}'`);

      totalPaise += product.price_paise * qty;
      lineItems.push({ productId, qty, pricePaise: product.price_paise });
    }

    const order = await ordersData.create(trx, { userId, totalPaise, status: 'pending' });
    await orderItemsData.createMany(trx, order.id, lineItems);
    await historyData.append(trx, { orderId: order.id, status: 'pending', actorId: userId });
    await shipmentsData.create(trx, { orderId: order.id });
    await auditData.append(trx, {
      actorId: userId,
      action: 'order.place',
      entityType: 'order',
      entityId: order.id,
      payload: { totalPaise, items: lineItems },
    });

    return { orderId: order.id, status: order.status, totalPaise };
  }).then((result) => {
    productCache.invalidate(); // stock just changed
    return result;
  });
}

module.exports = { placeOrder };
