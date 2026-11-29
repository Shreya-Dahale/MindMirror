// All environment settings are read here, in one place.
require('dotenv').config({ quiet: true });

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI,
  // Verification stays ON unless it is explicitly set to "false".
  requireEmailVerification: process.env.REQUIRE_EMAIL_VERIFICATION !== 'false',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX) || 300,
  writeLimitMax: Number(process.env.WRITE_LIMIT_MAX) || 60,
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
};

// Refuse to start production with unsafe settings.
module.exports.checkProductionSettings = function checkProductionSettings(cfg = module.exports, raw = process.env) {
  if (cfg.nodeEnv !== 'production') return;
  const problems = [];
  if (!cfg.requireEmailVerification) problems.push('REQUIRE_EMAIL_VERIFICATION must not be false');
  if (!raw.CORS_ORIGINS) problems.push('CORS_ORIGINS must be set');
  if (cfg.corsOrigins.some((o) => !o.startsWith('https://'))) problems.push('CORS_ORIGINS must use https');
  if (raw.FIREBASE_AUTH_EMULATOR_HOST) problems.push('FIREBASE_AUTH_EMULATOR_HOST must not be set (it disables token checks)');
  if (problems.length) throw new Error(`Unsafe production settings: ${problems.join('; ')}`);
};
