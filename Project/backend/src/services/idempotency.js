const idempotencyData = require('../data/idempotencyData');
const { ConflictError } = require('./errors');

// Runs fn(trx) inside a transaction, guarded by idempotencyKey so a retried/double-clicked
// request returns the original result instead of re-running the operation.
// Atomicity comes from idempotency_keys.key being the PRIMARY KEY: a concurrent duplicate
// insert fails at the DB with ER_DUP_ENTRY instead of racing past a SELECT-then-INSERT.
async function withIdempotency(db, key, operation, fn) {
  if (!key) {
    return db.transaction(fn);
  }

  const existing = await idempotencyData.getByKey(db, key);
  if (existing) {
    if (existing.result_json != null) return existing.result_json;
    throw new ConflictError('A request with this idempotency key is already in progress');
  }

  try {
    return await db.transaction(async (trx) => {
      const created = await idempotencyData.createIfAbsent(trx, key, operation);
      if (!created) {
        throw Object.assign(new Error('idempotency key race'), { code: 'IDEMPOTENCY_RACE' });
      }
      const result = await fn(trx);
      await idempotencyData.saveResult(trx, key, result);
      return result;
    });
  } catch (err) {
    if (err.code === 'IDEMPOTENCY_RACE' || err.code === 'ER_DUP_ENTRY') {
      const stored = await idempotencyData.getByKey(db, key);
      if (stored && stored.result_json != null) return stored.result_json;
      throw new ConflictError('A request with this idempotency key is already in progress');
    }
    throw err;
  }
}

module.exports = { withIdempotency };
