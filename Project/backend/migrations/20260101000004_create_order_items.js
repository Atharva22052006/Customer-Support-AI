exports.up = function (knex) {
  return knex.schema.createTable('order_items', (t) => {
    t.increments('id').primary();
    t.integer('order_id').unsigned().notNullable().references('id').inTable('orders');
    t.integer('product_id').unsigned().notNullable().references('id').inTable('products');
    t.integer('qty').notNullable();
    t.integer('price_paise').notNullable(); // price at time of purchase, never re-read from products

    t.index('order_id');
    t.index('product_id');
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('order_items');
};
