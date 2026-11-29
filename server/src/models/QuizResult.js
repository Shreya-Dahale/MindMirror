const { Schema, model } = require('mongoose');

// WHO-5 results are kept separate from journal mood tracking.
const quizResultSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  answers: {
    type: [{ type: Number, min: 0, max: 5 }],
    validate: [(a) => a.length === 5, 'Five answers are needed.'],
  },
  rawScore: { type: Number, required: true, min: 0, max: 25 },
  percentageScore: { type: Number, required: true, min: 0, max: 100 },
  questionnaireVersion: { type: String, required: true },
  completedAt: { type: Date, default: Date.now },
});
quizResultSchema.index({ userId: 1, completedAt: -1 });

module.exports = model('QuizResult', quizResultSchema);
