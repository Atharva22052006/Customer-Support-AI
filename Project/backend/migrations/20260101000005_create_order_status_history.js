exports.up = function (knex) {
  return knex.schema.createTable('order_status_history', (t) => {
    t.increments('id').primary();
    t.integer('order_id').unsigned().notNullable().references('id').inTable('orders');
    t.string('status', 50).notNullable();
    t.string('reason', 500);
    t.integer('actor_id').unsigned().references('id').inTable('users');
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    // append-only: no updated_at, no update/delete path exposed in data layer

    t.index('order_id');
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('order_status_history');
};
