// Centralized business policy. Services and the state machine read from here only —
// never hardcode a threshold, window, or transition elsewhere.

const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
  'refund_requested',
  'refunded',
];

// allowed status -> [allowed next statuses]
const TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: ['refund_requested'],
  refund_requested: ['refunded', 'delivered'], // rejected refund reverts order to delivered
  cancelled: [],
  refunded: [],
};

// cancel allowed only while order has not shipped yet
const CANCELLABLE_STATUSES = ['pending', 'confirmed', 'packed'];

// refund request allowed only after delivery, within this many days of delivery
const REFUND_WINDOW_DAYS = 14;

// refund requests at or above this amount require admin approval instead of auto-approval
const REFUND_APPROVAL_THRESHOLD_PAISE = 500000; // 5,000.00 in major currency unit

module.exports = {
  ORDER_STATUSES,
  TRANSITIONS,
  CANCELLABLE_STATUSES,
  REFUND_WINDOW_DAYS,
  REFUND_APPROVAL_THRESHOLD_PAISE,
};
