const {
  TRANSITIONS,
  CANCELLABLE_STATUSES,
  REFUND_WINDOW_DAYS,
  REFUND_APPROVAL_THRESHOLD_PAISE,
} = require('../config/policy');

// Pure, no DB. All functions take plain data, return a decision — never throw for a business refusal.

function canTransition(fromStatus, toStatus) {
  const allowed = TRANSITIONS[fromStatus] || [];
  if (allowed.includes(toStatus)) {
    return { allowed: true, reason: null };
  }
  return {
    allowed: false,
    reason: `Cannot move order from '${fromStatus}' to '${toStatus}'`,
  };
}

function canCancel(order) {
  if (CANCELLABLE_STATUSES.includes(order.status)) {
    return { allowed: true, reason: null };
  }
  return {
    allowed: false,
    reason: `Order cannot be cancelled once it is '${order.status}'`,
  };
}

// order.deliveredAt must be a Date (resolved by the caller from order_status_history,
// since this function stays DB-free). now is a Date, passed in so callers/tests control it.
function canRefund(order, now) {
  if (order.status !== 'delivered') {
    return {
      allowed: false,
      reason: `Refund can only be requested for a delivered order, not '${order.status}'`,
    };
  }

  if (!order.deliveredAt) {
    return { allowed: false, reason: 'Order has no recorded delivery date' };
  }

  const deadline = new Date(order.deliveredAt.getTime() + REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  if (now.getTime() > deadline.getTime()) {
    return {
      allowed: false,
      reason: `Refund window of ${REFUND_WINDOW_DAYS} days has expired`,
    };
  }

  return { allowed: true, reason: null };
}

function needsApproval(amountPaise) {
  return amountPaise >= REFUND_APPROVAL_THRESHOLD_PAISE;
}

module.exports = { canTransition, canCancel, canRefund, needsApproval };
