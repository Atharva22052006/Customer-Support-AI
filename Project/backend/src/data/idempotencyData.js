function getByKey(db, key) {
  return db('idempotency_keys').where({ key }).first();
}

// Atomic insert-if-absent: relies on `key` being the primary key, so a concurrent
// duplicate insert fails with ER_DUP_ENTRY instead of racing past a SELECT-then-INSERT.
async function createIfAbsent(trx, key, operation) {
  try {
    await trx('idempotency_keys').insert({ key, operation });
    return true; // we created it, caller should run the operation
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return false; // already exists, caller should reuse stored result
    throw err;
  }
}

function saveResult(trx, key, result) {
  return trx('idempotency_keys').where({ key }).update({ result_json: JSON.stringify(result) });
}

module.exports = { getByKey, createIfAbsent, saveResult };
