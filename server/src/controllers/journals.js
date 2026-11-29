const Journal = require('../models/Journal');
const Analysis = require('../models/Analysis');
const DailyMetric = require('../models/DailyMetric');
const Suggestion = require('../models/Suggestion');
const pipeline = require('../services/analysisPipeline');
const safetyService = require('../services/safety');
const { ApiError, NotImplementedError } = require('../utils/errors');
const { todayIn } = require('../utils/dates');
const { HELP } = require('../config/constants');

function publicJournal(j) {
  return {
    id: j.id,
    localDate: j.localDate,
    dayText: j.dayText,
    upsetText: j.upsetText,
    excitingText: j.excitingText,
    analysisStatus: j.analysisStatus,
    createdAt: j.createdAt,
    updatedAt: j.updatedAt,
  };
}

// Ownership check: the query always includes userId. Someone else's journal gives
// the same 404 as a missing one, so the API does not reveal that it exists.
async function findOwn(req) {
  const journal = await Journal.findOne({ _id: req.valid.params.id, userId: req.user._id });
  if (!journal) throw new ApiError(404, 'JOURNAL_NOT_FOUND', 'Journal not found.');
  return journal;
}

// Remove calculated results for a date, then ask the pipeline to rebuild them.
// Removing first means old results are never shown after an edit or delete.
async function refreshDay(userId, localDate) {
  await DailyMetric.deleteMany({ userId, localDate });
  await Suggestion.deleteMany({ userId, localDate });
  try {
    await pipeline.recomputeDay(userId, localDate);
  } catch (err) {
    if (!(err instanceof NotImplementedError)) console.error(`recomputeDay failed: ${err.name}`);
  }
}

// The crisis check runs first and on its own, so an ML failure cannot hide its result.
async function runSafetyCheck(journal) {
  try {
    const texts = [journal.dayText, journal.upsetText, journal.excitingText].filter(Boolean);
    const result = await safetyService.checkCrisisLanguage(texts);
    if (result?.status === 'triggered' || result?.status === 'no_match') return { status: result.status };
  } catch (err) {
    if (!(err instanceof NotImplementedError)) console.error(`Safety check failed: ${err.name}`);
  }
  return { status: 'not_checked' };
}

// An analysis problem must never lose the journal, which is already saved.
async function runAnalysis(journal) {
  let status = 'pending';
  try {
    await pipeline.analyseJournal(journal);
    status = 'complete';
  } catch (err) {
    if (!(err instanceof NotImplementedError)) {
      status = 'failed';
      console.error(`Journal analysis failed: ${err.name}`);
    }
  }
  // Save the status only if the journal was not edited or deleted in the meantime.
  const saved = await Journal.updateOne(
    { _id: journal._id, userId: journal.userId, revision: journal.revision },
    { analysisStatus: status },
    { timestamps: false }
  );
  if (saved.matchedCount === 0) {
    await Analysis.deleteMany({ journalId: journal._id }); // result is stale or orphaned
    const current = await Journal.exists({ _id: journal._id });
    if (current) await Journal.updateOne({ _id: journal._id }, { analysisStatus: 'pending' }, { timestamps: false });
    throw new ApiError(409, 'JOURNAL_CHANGED', 'This journal changed while it was being processed. Reload it.');
  }
  journal.analysisStatus = status;
}

async function processJournal(journal) {
  const safety = await runSafetyCheck(journal);
  try {
    await runAnalysis(journal);
  } catch (err) {
    // Never swallow a triggered safety result because of a later problem.
    if (safety.status !== 'triggered') throw err;
  }
  return safety;
}

// "not_checked" must never be shown to the user as "safe".
const respond = (res, code, journal, safety) =>
  res.status(code).json({ journal: publicJournal(journal), safety, help: HELP });

async function create(req, res) {
  const body = req.valid.body;
  const today = todayIn(req.user.timezone);
  const localDate = body.localDate || today;
  if (localDate > today) throw new ApiError(400, 'FUTURE_DATE', 'A journal cannot be dated in the future.');

  const journal = await Journal.create({ ...body, localDate, userId: req.user._id });
  const safety = await processJournal(journal);
  await refreshDay(req.user._id, localDate);
  respond(res, 201, journal, safety);
}

async function list(req, res) {
  const { date, from, to, page, limit } = req.valid.query;
  const filter = { userId: req.user._id };
  if (date) filter.localDate = date;
  else if (from || to) filter.localDate = { ...(from && { $gte: from }), ...(to && { $lte: to }) };

  const [items, total] = await Promise.all([
    Journal.find(filter).sort({ localDate: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Journal.countDocuments(filter),
  ]);
  res.json({ journals: items.map(publicJournal), page, limit, total });
}

async function getOne(req, res) {
  const journal = await findOwn(req);
  const analysis = await Analysis.findOne({ journalId: journal._id, userId: req.user._id })
    .select('themes emotionPercentages toneSplit modelVersion analysedAt -_id')
    .lean();
  res.json({ journal: publicJournal(journal), analysis, help: HELP });
}

async function update(req, res) {
  // One atomic update, so two edits at once cannot end up with the same revision.
  const journal = await Journal.findOneAndUpdate(
    { _id: req.valid.params.id, userId: req.user._id },
    { $set: { ...req.valid.body, analysisStatus: 'pending' }, $inc: { revision: 1 } },
    { returnDocument: 'after', runValidators: true }
  );
  if (!journal) throw new ApiError(404, 'JOURNAL_NOT_FOUND', 'Journal not found.');
  await Analysis.deleteMany({ journalId: journal._id }); // the old result is now out of date
  const safety = await processJournal(journal);
  await refreshDay(req.user._id, journal.localDate);
  respond(res, 200, journal, safety);
}

// Retry analysis for a saved journal (for example, if the ML service was down).
async function reanalyse(req, res) {
  const journal = await findOwn(req);
  await Analysis.deleteMany({ journalId: journal._id });
  const safety = await processJournal(journal);
  await refreshDay(req.user._id, journal.localDate);
  respond(res, 200, journal, safety);
}

async function remove(req, res) {
  const journal = await findOwn(req);
  // The journal goes first, so a running analysis sees that it is gone.
  await Journal.deleteOne({ _id: journal._id, userId: req.user._id });
  await Analysis.deleteMany({ journalId: journal._id, userId: req.user._id });
  await refreshDay(req.user._id, journal.localDate);
  res.status(204).end();
}

module.exports = { create, list, getOne, update, reanalyse, remove };
