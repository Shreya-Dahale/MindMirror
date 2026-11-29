const { ApiError } = require('../utils/errors');

function notFound(req, res, next) {
  next(new ApiError(404, 'NOT_FOUND', 'Route not found.'));
}

// Every error leaves the API in the same shape: { error: { code, message, details? } }
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'The request body is not valid JSON.' } });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'BODY_TOO_LARGE', message: 'The request is too large.' } });
  }
  if (err.name === 'DocumentNotFoundError') {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'This record no longer exists.' } });
  }
  // Other client errors raised by Express (bad encoding, bad URL escape, aborted body).
  const status = err.status || err.statusCode;
  if (status >= 400 && status < 500) {
    return res.status(status).json({ error: { code: 'BAD_REQUEST', message: 'The request could not be read.' } });
  }
  if (/^(MongooseServerSelectionError|MongoServerSelectionError|MongoNetworkError|MongoNetworkTimeoutError)$/.test(err.name)) {
    console.error(`Database unavailable: ${err.name}`);
    return res.status(503).json({ error: { code: 'DATABASE_UNAVAILABLE', message: 'Try again shortly.' } });
  }
  // Log only the error name and code locations. Error messages can contain journal text.
  const frames = String(err.stack || '').split('\n').filter((l) => /^\s+at /.test(l)).slice(0, 6);
  console.error([`Unexpected ${err.name || 'Error'} on ${req.method} ${req.route?.path || ''}`, ...frames].join('\n'));
  return res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Something went wrong.' } });
}

module.exports = { notFound, errorHandler };
