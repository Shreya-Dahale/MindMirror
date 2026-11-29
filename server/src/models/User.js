const { Schema, model } = require('mongoose');

// No passwords are stored here. Firebase Authentication handles them.
const userSchema = new Schema(
  {
    authUid: { type: String, required: true, unique: true },
    displayName: { type: String, default: '' },
    email: { type: String, default: null },
    timezone: { type: String, default: 'Asia/Kolkata' },
    isAdultConfirmed: { type: Boolean, default: false },
    analysisConsent: { type: Boolean, default: false },
    consentVersion: { type: String, default: null },
    consentAt: { type: Date, default: null },
    // Set when deletion starts. All other access is blocked from then on.
    deletionRequestedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = model('User', userSchema);
