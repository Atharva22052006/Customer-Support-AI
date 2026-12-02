const ordersData = require('../data/ordersData');
const historyData = require('../data/orderStatusHistoryData');
const refundData = require('../data/refundRequestsData');
const auditData = require('../data/auditLogsData');
const { canRefund } = require('./orderStateMachine');
const { withIdempotency } = require('./idempotency');
const { BusinessError, NotFoundError, ConflictError } = require('./errors');

async function requestRefund(db, { orderId, userId, amountPaise, reason, idempotencyKey }) {
  return withIdempotency(db, idempotencyKey, 'requestRefund', async (trx) => {
    const order = await ordersData.lockById(trx, orderId);
    if (!order || order.user_id !== userId) throw new NotFoundError('Order not found');

    const deliveredRow = await historyData.findLatestByStatus(trx, orderId, 'delivered');
    const check = canRefund({ status: order.status, deliveredAt: deliveredRow ? deliveredRow.created_at : null }, new Date());
    if (!check.allowed) throw new BusinessError(check.reason);

    const amount = amountPaise ?? order.total_paise;
    if (amount <= 0 || amount > order.total_paise) {
      throw new BusinessError('Refund amount must be between 1 and the order total');
    }

    const affected = await ordersData.updateStatusConditional(trx, orderId, order.status, 'refund_requested');
    if (affected === 0) throw new ConflictError('Order status changed concurrently, please retry');

    const refund = await refundData.create(trx, { orderId, amountPaise: amount, reason });
    await historyData.append(trx, { orderId, status: 'refund_requested', reason, actorId: userId });
    await auditData.append(trx, { actorId: userId, action: 'refund.request', entityType: 'refund_request', entityId: refund.id, payload: { orderId, amountPaise: amount } });

    return { refundId: refund.id, orderId, status: 'pending' };
  });
}

module.exports = { requestRefund };
