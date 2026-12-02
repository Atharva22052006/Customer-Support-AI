const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { requireIdempotencyKey } = require('../middleware/idempotencyKey');
const { asyncHandler } = require('../middleware/asyncHandler');
const ordersData = require('../data/ordersData');
const orderItemsData = require('../data/orderItemsData');
const historyData = require('../data/orderStatusHistoryData');
const shipmentsData = require('../data/shipmentsData');
const { placeOrder } = require('../services/placeOrder');
const { cancelOrder } = require('../services/cancelOrder');
const { requestRefund } = require('../services/requestRefund');
const { NotFoundError } = require('../services/errors');
const { pagination, checkout, cancelOrderBody, refundRequestBody } = require('./schemas');

const router = express.Router();

router.use(requireAuth);

router.post(
  '/',
  validate(checkout),
  asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const result = await placeOrder(db, { userId: req.user.id, items: req.body.items });
    res.status(201).json(result);
  })
);

router.get(
  '/',
  validate(pagination, 'query'),
  asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const { page, limit } = req.query;
    const orders = await ordersData.listByUser(db, req.user.id, { limit, offset: (page - 1) * limit });
    res.json({ orders, page, limit });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const order = await ordersData.findByIdForUser(db, Number(req.params.id), req.user.id);
    if (!order) throw new NotFoundError('Order not found');
    const items = await orderItemsData.listByOrder(db, order.id);
    const shipment = await shipmentsData.findByOrder(db, order.id);
    res.json({ order, items, shipment });
  })
);

router.get(
  '/:id/history',
  asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const order = await ordersData.findByIdForUser(db, Number(req.params.id), req.user.id);
    if (!order) throw new NotFoundError('Order not found');
    const history = await historyData.listByOrder(db, order.id);
    res.json({ history });
  })
);

router.post(
  '/:id/cancel',
  requireIdempotencyKey,
  validate(cancelOrderBody),
  asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const result = await cancelOrder(db, {
      orderId: Number(req.params.id),
      userId: req.user.id,
      idempotencyKey: req.idempotencyKey,
      reason: req.body.reason,
    });
    res.json(result);
  })
);

router.post(
  '/:id/refund-request',
  requireIdempotencyKey,
  validate(refundRequestBody),
  asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const result = await requestRefund(db, {
      orderId: Number(req.params.id),
      userId: req.user.id,
      idempotencyKey: req.idempotencyKey,
      amountPaise: req.body.amountPaise,
      reason: req.body.reason,
    });
    res.status(201).json(result);
  })
);

module.exports = router;
