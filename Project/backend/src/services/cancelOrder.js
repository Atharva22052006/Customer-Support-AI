const ordersData = require('../data/ordersData');
const orderItemsData = require('../data/orderItemsData');
const productsData = require('../data/productsData');
const historyData = require('../data/orderStatusHistoryData');
const auditData = require('../data/auditLogsData');
const { canCancel } = require('./orderStateMachine');
const { withIdempotency } = require('./idempotency');
const { BusinessError, NotFoundError, ConflictError } = require('./errors');
const productCache = require('./productCatalogCache');

async function cancelOrder(db, { orderId, userId, idempotencyKey, reason }) {
  const result = await withIdempotency(db, idempotencyKey, 'cancelOrder', async (trx) => {
    const order = await ordersData.lockById(trx, orderId);
    if (!order || order.user_id !== userId) throw new NotFoundError('Order not found');

    const check = canCancel(order);
    if (!check.allowed) throw new BusinessError(check.reason);

    const affected = await ordersData.updateStatusConditional(trx, orderId, order.status, 'cancelled');
    if (affected === 0) throw new ConflictError('Order status changed concurrently, please retry');

    await historyData.append(trx, { orderId, status: 'cancelled', reason, actorId: userId });

    const items = await orderItemsData.listByOrder(trx, orderId);
    for (const item of items) {
      await productsData.restock(trx, item.product_id, item.qty);
    }

    await auditData.append(trx, { actorId: userId, action: 'order.cancel', entityType: 'order', entityId: orderId, payload: { reason } });

    return { orderId, status: 'cancelled' };
  });

  productCache.invalidate(); // stock just changed (or this was a cached duplicate result, harmless to clear)
  return result;
}

module.exports = { cancelOrder };
