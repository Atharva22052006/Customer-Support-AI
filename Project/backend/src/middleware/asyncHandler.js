// Express (v4) doesn't catch rejected promises from async route handlers on its own —
// wrap every async route so a thrown/rejected error reaches errorHandler instead of hanging.
function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

module.exports = { asyncHandler };
