// Centralized error handler. Service-layer errors (BusinessError/NotFoundError/ConflictError)
// already carry .status/.code/.message — every refused business operation surfaces a clear reason.
function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  const code = err.code || 'INTERNAL_ERROR';
  const message = status === 500 ? 'Unexpected error' : err.message;

  if (status === 500) console.error(err);

  res.status(status).json({ error: { code, message } });
}

function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
}

module.exports = { errorHandler, notFoundHandler };
