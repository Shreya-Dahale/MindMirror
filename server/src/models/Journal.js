const { Schema, model } = require('mongoose');

const journalSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    localDate: { type: String, required: true },
    dayText: { type: String, required: true },
    upsetText: { type: String, default: '' },
    excitingText: { type: String, default: '' },
    revision: { type: Number, default: 0 }, // goes up on every edit
    analysisStatus: { type: String, enum: ['pending', 'complete', 'failed'], default: 'pending' },
  },
  { timestamps: true }
);

// NOT unique: a user can write several journals on the same day.
journalSchema.index({ userId: 1, localDate: -1, createdAt: -1 });

module.exports = model('Journal', journalSchema);
