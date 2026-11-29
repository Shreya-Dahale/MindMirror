const User = require('../models/User');
const { ApiError } = require('../utils/errors');
const { CONSENT_VERSION, RECENT_LOGIN_SECONDS } = require('../config/constants');
const { deleteUserData } = require('../services/accountDeletion');

function publicUser(u) {
  return {
    id: u.id,
    displayName: u.displayName,
    email: u.email,
    timezone: u.timezone,
    isAdultConfirmed: u.isAdultConfirmed,
    analysisConsent: u.analysisConsent,
    consentVersion: u.consentVersion,
    consentAt: u.consentAt,
    createdAt: u.createdAt,
  };
}

function consentFields(given) {
  return {
    analysisConsent: given,
    consentVersion: given ? CONSENT_VERSION : null,
    consentAt: given ? new Date() : null,
  };
}

async function createMe(req, res) {
  const body = req.valid.body;
  try {
    const user = await User.create({
      authUid: req.auth.uid, // from the verified token
      email: req.auth.email, // from the verified token
      displayName: body.displayName || (req.auth.name || '').slice(0, 80),
      timezone: body.timezone,
      isAdultConfirmed: body.isAdultConfirmed,
      ...consentFields(body.analysisConsent),
    });
    res.status(201).json({ user: publicUser(user) });
  } catch (err) {
    if (err.code === 11000) throw new ApiError(409, 'PROFILE_EXISTS', 'This account already has a profile.');
    throw err;
  }
}

function getMe(req, res) {
  res.json({ user: publicUser(req.user) });
}

async function updateMe(req, res) {
  const { analysisConsent, ...changes } = req.valid.body;
  Object.assign(req.user, changes);
  // Keep the original consent time unless the choice actually changes.
  if (analysisConsent !== undefined && analysisConsent !== req.user.analysisConsent) {
    Object.assign(req.user, consentFields(analysisConsent));
  }
  await req.user.save();
  res.json({ user: publicUser(req.user) });
}

// Does not use requireProfile, so a half-finished deletion can be retried.
const deleteMe = (deleteAuthUser) => async (req, res) => {
  const age = Math.floor(Date.now() / 1000) - (req.auth.authTime || 0);
  if (age > RECENT_LOGIN_SECONDS) {
    throw new ApiError(401, 'RECENT_LOGIN_REQUIRED', 'Sign in again before deleting your account.');
  }
  // 1) database records, 2) the Firebase login
  await deleteUserData(req.auth.uid);
  try {
    await deleteAuthUser(req.auth.uid);
  } catch (err) {
    if (err.code !== 'auth/user-not-found') {
      throw new ApiError(502, 'AUTH_DELETE_FAILED', 'Your data was deleted, but the login was not. Try again.');
    }
  }
  res.status(204).end();
};

module.exports = { createMe, getMe, updateMe, deleteMe };
