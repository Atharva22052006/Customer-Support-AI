exports.up = function (knex) {
  return knex.schema.createTable('policy_documents', (t) => {
    t.increments('id').primary();
    t.string('key', 100).notNullable();
    t.json('value_json').notNullable();
    t.integer('version').notNullable().defaultTo(1);
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());

    t.unique(['key', 'version']);
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('policy_documents');
};
