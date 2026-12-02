exports.up = function (knex) {
  return knex.schema.createTable('products', (t) => {
    t.increments('id').primary();
    t.string('name', 255).notNullable();
    t.text('description');
    t.integer('price_paise').notNullable();
    t.integer('stock').notNullable().defaultTo(0);
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    t.timestamp('updated_at').notNullable().defaultTo(knex.fn.now());
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('products');
};
