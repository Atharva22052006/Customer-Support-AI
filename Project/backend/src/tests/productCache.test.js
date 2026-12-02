process.env.NODE_ENV = 'test';
require('dotenv').config();

const { createDb } = require('../config/db');
const productsData = require('../data/productsData');
const cache = require('../services/productCatalogCache');

let db;

beforeAll(() => {
  db = createDb();
});

afterAll(() => db.destroy());

beforeEach(async () => {
  cache.invalidate();
  await db('order_items').del();
  await db('products').del();
});

test('repeated reads are served from cache (no second DB round trip needed to see the same value)', async () => {
  const product = await productsData.create(db, { name: 'Original', pricePaise: 100, stock: 10 });

  const first = await cache.findByIdCached(db, product.id);
  expect(first.name).toBe('Original');

  // mutate the DB directly, bypassing the cache
  await db('products').where({ id: product.id }).update({ name: 'Changed', stock: 999 });

  const stillCached = await cache.findByIdCached(db, product.id);
  expect(stillCached.name).toBe('Original'); // stale on purpose — proves caching is happening
});

test('invalidate() makes the next read reflect the change immediately', async () => {
  const product = await productsData.create(db, { name: 'Original', pricePaise: 100, stock: 10 });
  await cache.findByIdCached(db, product.id); // warm the cache

  await db('products').where({ id: product.id }).update({ name: 'Changed' });
  cache.invalidate();

  const fresh = await cache.findByIdCached(db, product.id);
  expect(fresh.name).toBe('Changed');
});

test('listCached is also invalidated', async () => {
  await productsData.create(db, { name: 'A', pricePaise: 100, stock: 1 });
  const before = await cache.listCached(db, { limit: 10, offset: 0 });
  expect(before).toHaveLength(1);

  await productsData.create(db, { name: 'B', pricePaise: 100, stock: 1 });
  const stillCached = await cache.listCached(db, { limit: 10, offset: 0 });
  expect(stillCached).toHaveLength(1);

  cache.invalidate();
  const fresh = await cache.listCached(db, { limit: 10, offset: 0 });
  expect(fresh).toHaveLength(2);
});
