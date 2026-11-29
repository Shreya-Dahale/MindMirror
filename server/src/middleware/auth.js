const { ApiError } = require('../utils/errors');
const User = require('../models/User');

// Only these Firebase sign-in methods are accepted (not anonymous, phone, custom, etc.).
const ALLOWED_PROVIDERS = ['password', 'google.com'];

// Firebase codes that mean "this token is not acceptable". Anything else (network,
// configuration, outage) is reported as 503. Either way the request is refused.
const BAD_TOKEN_CODES = [
  'auth/argument-error', 'auth/invalid-id-token', 'auth/id-token-expired',
  'auth/id-token-revoked', 'auth/user-disabled', 'auth/user-not-found',
];

// Step 1: check the Firebase ID token sent as "Authorization: Bearer <token>".
// The user's identity comes ONLY from the verified token, never from the request body or URL.
function requireAuth({ verifyToken, requireEmailVerification }) {
  return async function auth(req, res, next) {
    const match = /^Bearer\s+(\S+)$/i.exec(req.get('authorization') || '');
    if (!match) throw new ApiError(401, 'AUTH_REQUIRED', 'Sign in to continue.');

    let decoded;
    try {
      decoded = await verifyToken(match[1]);
    } catch (err) {
      if (!BAD_TOKEN_CODES.includes(err && err.code)) {
        throw new ApiError(503, 'AUTH_UNAVAILABLE', 'Sign-in could not be checked. Try again.');
      }
      throw new ApiError(401, 'INVALID_TOKEN', 'Your session is invalid or has expired. Sign in again.');
    }

    const provider = decoded.firebase && decoded.firebase.sign_in_provider;
    if (!decoded.uid || !ALLOWED_PROVIDERS.includes(provider)) {
      throw new ApiError(403, 'SIGN_IN_METHOD_NOT_ALLOWED', 'Sign in with Google or email and password.');
    }
    if (requireEmailVerification && provider === 'password' && decoded.email_verified !== true) {
      throw new ApiError(403, 'EMAIL_NOT_VERIFIED', 'Verify your email address, then sign in again.');
    }

    req.auth = {
      uid: decoded.uid,
      email: decoded.email || null,
      name: decoded.name || null,
      authTime: decoded.auth_time,
    };
    next();
  };
}

// Step 2: load this user's MindMirror profile. Every data query then filters by req.user._id.
async function requireProfile(req, res, next) {
  const user = await User.findOne({ authUid: req.auth.uid });
  if (!user) throw new ApiError(404, 'PROFILE_NOT_FOUND', 'Create your profile first.');
  if (user.deletionRequestedAt) {
    throw new ApiError(409, 'ACCOUNT_BEING_DELETED', 'This account is being deleted.');
  }
  req.user = user;
  next();
}

function requireAdult(req, res, next) {
  if (!req.user.isAdultConfirmed) {
    throw new ApiError(403, 'ADULT_CONFIRMATION_REQUIRED', 'MindMirror is for adults aged 18 and over.');
  }
  next();
}

function requireConsent(req, res, next) {
  if (!req.user.analysisConsent) {
    throw new ApiError(403, 'CONSENT_REQUIRED', 'Consent to journal analysis is needed for this action.');
  }
  next();
}

module.exports = { requireAuth, requireProfile, requireAdult, requireConsent };
