const { lockRowForUpdate, conditionalUpdate } = require('./dbHelpers');

function create(trx, { orderId, amountPaise, reason = null }) {
  return trx('refund_requests')
    .insert({ order_id: orderId, amount_paise: amountPaise, reason, status: 'pending' })
    .then(([id]) => findById(trx, id));
}

function findById(db, id) {
  return db('refund_requests').where({ id }).first();
}

function lockById(trx, id) {
  return lockRowForUpdate(trx, 'refund_requests', id);
}

function listPending(db, { limit = 20, offset = 0 } = {}) {
  return db('refund_requests').where({ status: 'pending' }).orderBy('id').limit(limit).offset(offset);
}

// Succeeds only if the request is still pending — guards against double approve/reject.
function decideConditional(trx, id, decision, decidedBy) {
  return conditionalUpdate(trx, 'refund_requests', id, { status: 'pending' }, {
    status: decision,
    decided_by: decidedBy,
    decided_at: trx.fn.now(),
  });
}

module.exports = { create, findById, lockById, listPending, decideConditional };
