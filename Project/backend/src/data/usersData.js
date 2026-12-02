function create(db, { email, passwordHash, role = 'customer' }) {
  return db('users')
    .insert({ email, password_hash: passwordHash, role })
    .then(([id]) => findById(db, id));
}

function findById(db, id) {
  return db('users').where({ id }).first();
}

function findByEmail(db, email) {
  return db('users').where({ email }).first();
}

module.exports = { create, findById, findByEmail };
