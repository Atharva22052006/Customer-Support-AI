// append-only: this module exposes no update or delete.

function append(trx, { orderId, status, reason = null, actorId = null }) {
  return trx('order_status_history').insert({ order_id: orderId, status, reason, actor_id: actorId });
}

function listByOrder(db, orderId) {
  return db('order_status_history').where({ order_id: orderId }).orderBy('id');
}

// Most recent history row for the order with the given status — used to resolve
// e.g. deliveredAt for canRefund without storing it redundantly on orders.
function findLatestByStatus(db, orderId, status) {
  return db('order_status_history').where({ order_id: orderId, status }).orderBy('id', 'desc').first();
}

module.exports = { append, listByOrder, findLatestByStatus };
