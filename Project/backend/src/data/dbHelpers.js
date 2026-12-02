// Generic helpers shared by data modules. trx is a knex transaction.

function lockRowForUpdate(trx, table, id) {
  return trx(table).where({ id }).forUpdate().first();
}

// Only succeeds if the row still matches whereExtra at update time — the guard
// against lost updates / stale writes under concurrency. Returns affected row count.
async function conditionalUpdate(trx, table, id, whereExtra, updates) {
  const affected = await trx(table).where({ id, ...whereExtra }).update(updates);
  return affected;
}

module.exports = { lockRowForUpdate, conditionalUpdate };
