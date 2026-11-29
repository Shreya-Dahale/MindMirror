const { Schema, model } = require('mongoose');

const dailyMetricSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  localDate: { type: String, required: true },
  journalCount: { type: Number, default: 0 },
  emotionPercentages: { type: Schema.Types.Mixed, default: null },
  toneSplit: { type: Schema.Types.Mixed, default: null },
  // null means "No data". Never store 0 for missing data.
  happinessIndex: { type: Number, default: null },
  tensionSignal: { type: Number, default: null },
  consistency: { type: Number, default: null },
  formulaVersion: { type: String, required: true },
});

// Exactly one record per user per date.
dailyMetricSchema.index({ userId: 1, localDate: 1 }, { unique: true });

module.exports = model('DailyMetric', dailyMetricSchema);
