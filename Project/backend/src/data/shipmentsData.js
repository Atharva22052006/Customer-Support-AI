function create(trx, { orderId, carrier = null, trackingNo = null, status = 'pending' }) {
  return trx('shipments').insert({ order_id: orderId, carrier, tracking_no: trackingNo, status });
}

function findByOrder(db, orderId) {
  return db('shipments').where({ order_id: orderId }).first();
}

function updateStatus(trx, orderId, status) {
  return trx('shipments').where({ order_id: orderId }).update({ status, updated_at: trx.fn.now() });
}

module.exports = { create, findByOrder, updateStatus };
