const { rateLimit } = require('express-rate-limit');

const handler = (req, res) =>
  res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests. Try again later.' } });
const base = { windowMs: 15 * 60 * 1000, standardHeaders: 'draft-7', legacyHeaders: false, handler };

// Counters are kept in memory: use a shared store if you run more than one server.
module.exports = {
  // Per IP address, before the token is checked.
  ipLimiter: (limit) => rateLimit({ ...base, limit }),
  // Per signed-in account, for requests that change data.
  userWriteLimiter: (limit) =>
    rateLimit({
      ...base,
      limit,
      keyGenerator: (req) => `user:${req.auth.uid}`,
      skip: (req) => ['GET', 'HEAD', 'OPTIONS'].includes(req.method),
    }),
};
