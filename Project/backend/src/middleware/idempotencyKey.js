// Cancellation and refund requests must always carry an idempotency key — this is what
// makes a double-click or network retry safe (Phase 4 services/idempotency.js enforces it at the DB).
function requireIdempotencyKey(req, res, next) {
  const key = req.header('Idempotency-Key');
  if (!key) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Idempotency-Key header is required' } });
  }
  req.idempotencyKey = key;
  next();
}

module.exports = { requireIdempotencyKey };
