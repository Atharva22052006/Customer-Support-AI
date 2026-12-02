exports.up = function (knex) {
  return knex.schema.createTable('audit_logs', (t) => {
    t.increments('id').primary();
    t.integer('actor_id').unsigned().references('id').inTable('users');
    t.string('action', 100).notNullable();
    t.string('entity_type', 50).notNullable();
    t.integer('entity_id').unsigned().notNullable();
    t.json('payload_json');
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    // append-only: no update/delete path exposed in data layer

    t.index('entity_id');
    t.index(['entity_type', 'entity_id']);
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('audit_logs');
};
