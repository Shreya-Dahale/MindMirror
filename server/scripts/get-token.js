// Gets a Firebase ID token for testing the API without a frontend.
//   TEST_EMAIL=me@example.com TEST_PASSWORD=... npm run token -- signup   (create account, send verification email)
//   TEST_EMAIL=me@example.com TEST_PASSWORD=... npm run token             (sign in and print a token)
// Use a test account only. Tokens expire after about 1 hour. Do not share or commit them.
require('dotenv').config({ quiet: true });

const { FIREBASE_WEB_API_KEY: key, TEST_EMAIL: email, TEST_PASSWORD: password } = process.env;

async function call(action, body) {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${action}?key=${key}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
  return data;
}

async function main() {
  if (!key || !email || !password) throw new Error('Set FIREBASE_WEB_API_KEY, TEST_EMAIL and TEST_PASSWORD.');
  const signup = process.argv[2] === 'signup';
  const { idToken } = await call(signup ? 'signUp' : 'signInWithPassword', { email, password, returnSecureToken: true });
  if (signup) {
    await call('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken });
    console.log('Account created. Click the link in the verification email, then run: npm run token');
  } else {
    console.log(idToken);
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
