const knex = require('knex');
const knexfile = require('../../knexfile');

const env = process.env.NODE_ENV || 'development';

function createDb() {
  return knex(knexfile[env]);
}

module.exports = { createDb };
