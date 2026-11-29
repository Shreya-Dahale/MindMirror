const { Schema, model } = require('mongoose');

// Written by services/analysisPipeline.js (Shreya D).
const analysisSchema = new Schema({
  journalId: { type: Schema.Types.ObjectId, ref: 'Journal', required: true, unique: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  // [{ prompt, sentenceNumber, scores }]  Do not copy sentence text in here.
  sentenceResults: { type: [Schema.Types.Mixed], default: [] },
  themes: { type: [Schema.Types.Mixed], default: [] },
  emotionPercentages: { type: Schema.Types.Mixed, default: null },
  toneSplit: { type: Schema.Types.Mixed, default: null },
  modelVersion: { type: String, required: true },
  analysedAt: { type: Date, default: Date.now },
});

module.exports = model('Analysis', analysisSchema);
