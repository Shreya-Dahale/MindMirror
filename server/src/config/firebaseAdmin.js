const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

function firebaseAuth() {
  if (!getApps().length) {
    const { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } = process.env;
    if (!FIREBASE_PROJECT_ID || !FIREBASE_CLIENT_EMAIL || !FIREBASE_PRIVATE_KEY) {
      throw new Error('Firebase Admin settings are missing. See .env.example.');
    }
    initializeApp({
      credential: cert({
        projectId: FIREBASE_PROJECT_ID,
        clientEmail: FIREBASE_CLIENT_EMAIL,
        // .env files store line breaks as the two characters \n
        privateKey: FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
      }),
    });
  }
  return getAuth();
}

// The app receives these as dependencies, so tests can replace them with fakes.
module.exports = {
  firebaseAuth,
  // checkRevoked = true also rejects revoked, disabled and deleted accounts.
  // It costs one call to Firebase per request, which is fine at this scale.
  verifyToken: (token) => firebaseAuth().verifyIdToken(token, true),
  deleteAuthUser: (uid) => firebaseAuth().deleteUser(uid),
};
