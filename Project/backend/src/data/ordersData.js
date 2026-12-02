const { lockRowForUpdate, conditionalUpdate } = require('./dbHelpers');

function create(trx, { userId, totalPaise, status = 'pending' }) {
  return trx('orders')
    .insert({ user_id: userId, total_paise: totalPaise, status })
    .then(([id]) => findById(trx, id));
}

function findById(db, id) {
  return db('orders').where({ id }).first();
}

function findByIdForUser(db, id, userId) {
  return db('orders').where({ id, user_id: userId }).first();
}

function listByUser(db, userId, { limit = 20, offset = 0 } = {}) {
  return db('orders').where({ user_id: userId }).orderBy('id', 'desc').limit(limit).offset(offset);
}

function listAll(db, { limit = 20, offset = 0, status = null } = {}) {
  const q = db('orders').orderBy('id', 'desc').limit(limit).offset(offset);
  if (status) q.where({ status });
  return q;
}

function lockById(trx, id) {
  return lockRowForUpdate(trx, 'orders', id);
}

// Succeeds only if the order is still in fromStatus — the conditional guard that stops
// two concurrent requests from both transitioning the same order.
function updateStatusConditional(trx, id, fromStatus, toStatus) {
  return conditionalUpdate(trx, 'orders', id, { status: fromStatus }, {
    status: toStatus,
    updated_at: trx.fn.now(),
  });
}

module.exports = { create, findById, findByIdForUser, listByUser, listAll, lockById, updateStatusConditional };
