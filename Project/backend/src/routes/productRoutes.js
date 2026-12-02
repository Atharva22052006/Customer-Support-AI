const express = require('express');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/asyncHandler');
const productCache = require('../services/productCatalogCache');
const { NotFoundError } = require('../services/errors');
const { pagination } = require('./schemas');

const router = express.Router();

router.get(
  '/',
  validate(pagination, 'query'),
  asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const { page, limit } = req.query;
    const products = await productCache.listCached(db, { limit, offset: (page - 1) * limit });
    res.json({ products, page, limit });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const product = await productCache.findByIdCached(db, Number(req.params.id));
    if (!product) throw new NotFoundError('Product not found');
    res.json({ product });
  })
);

module.exports = router;
