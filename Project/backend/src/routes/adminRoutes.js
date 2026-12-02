const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/authorize');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/asyncHandler');
const ordersData = require('../data/ordersData');
const orderItemsData = require('../data/orderItemsData');
const historyData = require('../data/orderStatusHistoryData');
const shipmentsData = require('../data/shipmentsData');
const refundData = require('../data/refundRequestsData');
const { advanceStatus } = require('../services/advanceStatus');
const { approveRefund } = require('../services/approveRefund');
const { NotFoundError } = require('../services/errors');
const { pagination, adminOrdersQuery, advanceStatusBody, refundDecisionBody } = require('./schemas');

const router = express.Router();

router.use(requireAuth);

router.get(
  '/orders',
  requireRole('staff', 'admin'),
  validate(adminOrdersQuery, 'query'),
  asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const { page, limit, status } = req.query;
    const orders = await ordersData.listAll(db, { limit, offset: (page - 1) * limit, status });
    res.json({ orders, page, limit });
  })
);

router.get(
  '/orders/:id',
  requireRole('staff', 'admin'),
  asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const order = await ordersData.findById(db, Number(req.params.id));
    if (!order) throw new NotFoundError('Order not found');
    const items = await orderItemsData.listByOrder(db, order.id);
    const history = await historyData.listByOrder(db, order.id);
    const shipment = await shipmentsData.findByOrder(db, order.id);
    res.json({ order, items, history, shipment });
  })
);

router.post(
  '/orders/:id/advance-status',
  requireRole('staff', 'admin'),
  validate(advanceStatusBody),
  asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const result = await advanceStatus(db, {
      orderId: Number(req.params.id),
      toStatus: req.body.toStatus,
      actorId: req.user.id,
      reason: req.body.reason,
    });
    res.json(result);
  })
);

router.get(
  '/refunds',
  requireRole('staff', 'admin'),
  validate(pagination, 'query'),
  asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const { page, limit } = req.query;
    const refunds = await refundData.listPending(db, { limit, offset: (page - 1) * limit });
    res.json({ refunds, page, limit });
  })
);

router.post(
  '/refunds/:id/decide',
  requireRole('admin'),
  validate(refundDecisionBody),
  asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const result = await approveRefund(db, {
      refundId: Number(req.params.id),
      adminId: req.user.id,
      decision: req.body.decision,
      reason: req.body.reason,
    });
    res.json(result);
  })
);

module.exports = router;
