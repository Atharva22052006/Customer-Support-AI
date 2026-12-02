const productsData = require('../data/productsData');

// Simple in-memory cache for the product catalog. One process only — fine for this
// single-instance demo app; a multi-instance deployment would need a shared cache (Redis)
// cleared via pub/sub instead of this local Map.
const cache = new Map();

async function listCached(db, { limit, offset }) {
  const key = `list:${limit}:${offset}`;
  if (cache.has(key)) return cache.get(key);
  const result = await productsData.list(db, { limit, offset });
  cache.set(key, result);
  return result;
}

async function findByIdCached(db, id) {
  const key = `id:${id}`;
  if (cache.has(key)) return cache.get(key);
  const result = await productsData.findById(db, id);
  cache.set(key, result);
  return result;
}

// Any product create/update/stock change invalidates the whole cache — simplest
// correct option; a single-product targeted invalidation isn't worth the complexity here.
function invalidate() {
  cache.clear();
}

module.exports = { listCached, findByIdCached, invalidate };
