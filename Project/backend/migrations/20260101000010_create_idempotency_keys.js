exports.up = function (knex) {
  return knex.schema.createTable('idempotency_keys', (t) => {
    t.string('key', 100).primary();
    t.string('operation', 100).notNullable();
    t.json('result_json');
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('idempotency_keys');
};
