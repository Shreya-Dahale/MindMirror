const mongoose = require('mongoose');
const env = require('./config/env');
const { connectDb } = require('./config/db');
const firebase = require('./config/firebaseAdmin');
const { createApp } = require('./app');

async function main() {
  env.checkProductionSettings();
  firebase.firebaseAuth(); // stop at startup if Firebase settings are wrong
  await connectDb(env.mongoUri);
  const server = createApp(firebase).listen(env.port, (err) => {
    if (err) throw err;
    console.log(`MindMirror API running on http://localhost:${env.port}`);
  });
  // Drop slow or stalled connections.
  server.requestTimeout = 30000;
  server.headersTimeout = 15000;

  const shutdown = () => server.close(() => mongoose.disconnect().finally(() => process.exit(0)));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(`Could not start: ${err.message}`);
  process.exit(1);
});
