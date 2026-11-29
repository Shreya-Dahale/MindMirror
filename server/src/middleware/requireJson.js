const { ApiError } = require('../utils/errors');

// A request that carries a body must declare it as JSON.
module.exports = function requireJson(req, res, next) {
  const hasBody = Number(req.get('content-length')) > 0 || req.get('transfer-encoding') !== undefined;
  if (hasBody && !req.is('application/json')) {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Send the request body as application/json.');
  }
  next();
};
