const ordersData = require('../data/ordersData');
const shipmentsData = require('../data/shipmentsData');
const historyData = require('../data/orderStatusHistoryData');
const auditData = require('../data/auditLogsData');
const { canTransition } = require('./orderStateMachine');
const { BusinessError, NotFoundError, ConflictError } = require('./errors');

const SHIPMENT_STATUS_BY_ORDER_STATUS = { packed: 'packed', shipped: 'shipped', delivered: 'delivered' };

// actorId must already be verified as staff/admin by the caller (middleware, Phase 5).
async function advanceStatus(db, { orderId, toStatus, actorId, reason }) {
  return db.transaction(async (trx) => {
    const order = await ordersData.lockById(trx, orderId);
    if (!order) throw new NotFoundError('Order not found');

    const check = canTransition(order.status, toStatus);
    if (!check.allowed) throw new BusinessError(check.reason);

    const affected = await ordersData.updateStatusConditional(trx, orderId, order.status, toStatus);
    if (affected === 0) throw new ConflictError('Order status changed concurrently, please retry');

    await historyData.append(trx, { orderId, status: toStatus, reason, actorId });

    const shipmentStatus = SHIPMENT_STATUS_BY_ORDER_STATUS[toStatus];
    if (shipmentStatus) await shipmentsData.updateStatus(trx, orderId, shipmentStatus);

    await auditData.append(trx, { actorId, action: 'order.advanceStatus', entityType: 'order', entityId: orderId, payload: { from: order.status, to: toStatus, reason } });

    return { orderId, status: toStatus };
  });
}

module.exports = { advanceStatus };
