exports.up = function (knex) {
  return knex.schema.createTable('refund_requests', (t) => {
    t.increments('id').primary();
    t.integer('order_id').unsigned().notNullable().references('id').inTable('orders');
    t.integer('amount_paise').notNullable();
    t.enu('status', ['pending', 'approved', 'rejected']).notNullable().defaultTo('pending');
    t.string('reason', 500);
    t.integer('decided_by').unsigned().references('id').inTable('users');
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    t.timestamp('decided_at');

    t.index('order_id');
    t.index('status');
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('refund_requests');
};
