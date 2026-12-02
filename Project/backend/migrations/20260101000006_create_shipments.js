exports.up = function (knex) {
  return knex.schema.createTable('shipments', (t) => {
    t.increments('id').primary();
    t.integer('order_id').unsigned().notNullable().references('id').inTable('orders');
    t.string('carrier', 100);
    t.string('tracking_no', 100);
    t.enu('status', ['pending', 'packed', 'shipped', 'delivered']).notNullable().defaultTo('pending');
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    t.timestamp('updated_at').notNullable().defaultTo(knex.fn.now());

    t.index('order_id');
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('shipments');
};
