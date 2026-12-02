const { z } = require('zod');
const { ORDER_STATUSES } = require('../config/policy');

const pagination = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

const adminOrdersQuery = pagination.extend({
  status: z.enum(ORDER_STATUSES).optional(),
});

const register = z.object({
  email: z.string().email('A valid email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

const login = z.object({
  email: z.string().email('A valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

const checkout = z.object({
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        qty: z.coerce.number().int().positive(),
      })
    )
    .min(1, 'Order must contain at least one item'),
});

const cancelOrderBody = z.object({
  reason: z.string().max(500).optional(),
});

const refundRequestBody = z.object({
  amountPaise: z.coerce.number().int().positive().optional(),
  reason: z.string().max(500).optional(),
});

const advanceStatusBody = z.object({
  toStatus: z.enum(ORDER_STATUSES),
  reason: z.string().max(500).optional(),
});

const refundDecisionBody = z.object({
  decision: z.enum(['approved', 'rejected']),
  reason: z.string().max(500).optional(),
});

module.exports = {
  pagination,
  adminOrdersQuery,
  register,
  login,
  checkout,
  cancelOrderBody,
  refundRequestBody,
  advanceStatusBody,
  refundDecisionBody,
};
