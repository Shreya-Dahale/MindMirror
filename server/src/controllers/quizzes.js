// Route wiring is complete. Scoring lives in services/scoring.js (Shreya D).
const QuizResult = require('../models/QuizResult');
const scoring = require('../services/scoring');
const { WHO5_VERSION } = require('../config/constants');

function publicResult(r) {
  return {
    id: r.id,
    answers: r.answers,
    rawScore: r.rawScore,
    percentageScore: r.percentageScore,
    questionnaireVersion: r.questionnaireVersion,
    completedAt: r.completedAt,
  };
}

async function create(req, res) {
  const { answers } = req.valid.body;
  const { rawScore, percentageScore } = scoring.scoreWho5(answers); // 501 until written
  const result = await QuizResult.create({
    userId: req.user._id, answers, rawScore, percentageScore, questionnaireVersion: WHO5_VERSION,
  });
  res.status(201).json({ result: publicResult(result) });
}

async function list(req, res) {
  const { page, limit } = req.valid.query;
  const filter = { userId: req.user._id };
  const [items, total] = await Promise.all([
    QuizResult.find(filter).sort({ completedAt: -1 }).skip((page - 1) * limit).limit(limit),
    QuizResult.countDocuments(filter),
  ]);
  res.json({ results: items.map(publicResult), page, limit, total });
}

module.exports = { create, list };
