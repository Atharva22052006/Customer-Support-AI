function getLatest(db, key) {
  return db('policy_documents').where({ key }).orderBy('version', 'desc').first();
}

function create(db, { key, valueJson, version = 1 }) {
  return db('policy_documents').insert({ key, value_json: JSON.stringify(valueJson), version });
}

module.exports = { getLatest, create };
