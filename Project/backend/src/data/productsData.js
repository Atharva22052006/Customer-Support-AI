const { lockRowForUpdate } = require('./dbHelpers');

function create(db, { name, description = null, pricePaise, stock }) {
  return db('products')
    .insert({ name, description, price_paise: pricePaise, stock })
    .then(([id]) => findById(db, id));
}

function findById(db, id) {
  return db('products').where({ id }).first();
}

function list(db, { limit = 20, offset = 0 } = {}) {
  return db('products').orderBy('id').limit(limit).offset(offset);
}

function lockById(trx, id) {
  return lockRowForUpdate(trx, 'products', id);
}

// Only decrements if stock covers qty — prevents overselling under concurrent purchases.
// Caller must already hold the row lock (via lockById) in the same transaction.
async function decrementStockIfAvailable(trx, id, qty) {
  const affected = await trx('products').where('id', id).where('stock', '>=', qty).decrement('stock', qty);
  return affected > 0;
}

function restock(trx, id, qty) {
  return trx('products').where({ id }).increment('stock', qty);
}

module.exports = { create, findById, list, lockById, decrementStockIfAvailable, restock };
