exports.up = function (knex) {
  return knex.schema.createTable('orders', (t) => {
    t.increments('id').primary();
    t.integer('user_id').unsigned().notNullable().references('id').inTable('users');
    t.enu('status', [
      'pending',
      'confirmed',
      'packed',
      'shipped',
      'delivered',
      'cancelled',
      'refund_requested',
      'refunded',
    ])
      .notNullable()
      .defaultTo('pending');
    t.integer('total_paise').notNullable();
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    t.timestamp('updated_at').notNullable().defaultTo(knex.fn.now());

    t.index('user_id');
    t.index('status');
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('orders');
};
