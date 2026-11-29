// Shared test setup. Firebase is faked; routes, middleware and database queries are real.
const mongoose = require('mongoose');

let memory;
async function startDb() {
  // By default a temporary MongoDB is downloaded and started automatically.
  // Set MONGODB_URI_TEST to use your own EMPTY test database. Its data is erased.
  let uri = process.env.MONGODB_URI_TEST;
  if (!uri) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memory = await MongoMemoryServer.create();
    uri = memory.getUri('mindmirror_test');
  }
  if (!/test/i.test(new URL(uri).pathname)) throw new Error('The test database name must contain "test".');
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}

async function clearDb() {
  await Promise.all(Object.values(mongoose.models).map((m) => m.deleteMany({})));
}

async function stopDb() {
  await mongoose.disconnect();
  if (memory) await memory.stop();
}

const now = () => Math.floor(Date.now() / 1000);
const person = (uid, extra = {}) => ({
  uid, email: `${uid}@example.com`, email_verified: true, auth_time: now(),
  firebase: { sign_in_provider: 'password' }, ...extra,
});
const fail = (code) => Object.assign(new Error('x'), { code });

// Fake tokens: the token string chooses the identity.
const tokens = {
  alice: () => person('alice'),
  bob: () => person('bob'),
  unverified: () => person('carol', { email_verified: false }),
  google: () => person('gina', { firebase: { sign_in_provider: 'google.com' } }),
  anonymous: () => person('anon', { firebase: { sign_in_provider: 'anonymous' } }),
  stale: () => person('alice', { auth_time: now() - 3600 }),
  expired: () => { throw fail('auth/id-token-expired'); },
  revoked: () => { throw fail('auth/id-token-revoked'); },
  outage: () => { throw fail('app/network-error'); },
};

async function verifyToken(token) {
  if (!Object.hasOwn(tokens, token)) throw fail('auth/argument-error');
  return tokens[token]();
}

module.exports = { startDb, clearDb, stopDb, verifyToken };
