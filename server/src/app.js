const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const { ipLimiter, userWriteLimiter } = require('./middleware/limits');
const requireJson = require('./middleware/requireJson');
const env = require('./config/env');
const { requireAuth } = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/errors');

// verifyToken and deleteAuthUser are passed in: real Firebase in index.js, fakes in tests.
function createApp({
  verifyToken,
  deleteAuthUser,
  requireEmailVerification = env.requireEmailVerification,
  rateLimitMax = env.rateLimitMax,
  writeLimitMax = env.writeLimitMax,
}) {
  const app = express();
  app.disable('x-powered-by');
  if (env.trustProxy) app.set('trust proxy', env.trustProxy);

  app.use(helmet());
  app.use(cors({ origin: env.corsOrigins, allowedHeaders: ['Authorization', 'Content-Type'] }));
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store'); // journals must not be cached
    next();
  });

  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

  // The limit runs before token checks, so bad requests are limited too.
  app.use('/api', ipLimiter(rateLimitMax));

  // Every route below needs a valid token.
  const auth = requireAuth({ verifyToken, requireEmailVerification });
  const json = express.json({ limit: '100kb' });
  const writes = userWriteLimiter(writeLimitMax);
  const mount = (path, router) => app.use(path, auth, writes, requireJson, json, router);

  mount('/api/users', require('./routes/users')({ deleteAuthUser }));
  mount('/api/journals', require('./routes/journals'));
  mount('/api/quizzes', require('./routes/quizzes'));
  mount('/api/insights', require('./routes/insights'));
  mount('/api/calendar', require('./routes/calendar'));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
