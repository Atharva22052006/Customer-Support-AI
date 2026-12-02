const ordersData = require('../data/ordersData');
const refundData = require('../data/refundRequestsData');
const historyData = require('../data/orderStatusHistoryData');
const auditData = require('../data/auditLogsData');
const { BusinessError, NotFoundError, ConflictError } = require('./errors');

// decision: 'approved' | 'rejected'. adminId must already be verified as admin by the caller (middleware, Phase 5).
async function approveRefund(db, { refundId, adminId, decision, reason }) {
  if (!['approved', 'rejected'].includes(decision)) {
    throw new BusinessError(`Invalid refund decision '${decision}'`);
  }

  return db.transaction(async (trx) => {
    const refund = await refundData.lockById(trx, refundId);
    if (!refund) throw new NotFoundError('Refund request not found');
    if (refund.status !== 'pending') throw new BusinessError('Refund request already decided');

    const decided = await refundData.decideConditional(trx, refundId, decision, adminId);
    if (decided === 0) throw new ConflictError('Refund request changed concurrently, please retry');

    const order = await ordersData.lockById(trx, refund.order_id);
    const nextOrderStatus = decision === 'approved' ? 'refunded' : 'delivered';

    const orderUpdated = await ordersData.updateStatusConditional(trx, refund.order_id, order.status, nextOrderStatus);
    if (orderUpdated === 0) throw new ConflictError('Order status changed concurrently, please retry');

    await historyData.append(trx, { orderId: refund.order_id, status: nextOrderStatus, reason, actorId: adminId });
    await auditData.append(trx, {
      actorId: adminId,
      action: `refund.${decision}`,
      entityType: 'refund_request',
      entityId: refundId,
      payload: { reason },
    });

    return { refundId, decision, orderId: refund.order_id };
  });
}

module.exports = { approveRefund };
