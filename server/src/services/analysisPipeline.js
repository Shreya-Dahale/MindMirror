/**
 * OWNER: Shreya D.
 * Connects journal routes to ML analysis, theme tagging, daily metrics, and suggestions.
 * Crisis language check is run separately in the controller (and checked again before
 * writing normal suggestions so crisis-triggered days never receive ordinary mood tips).
 */

const Journal = require('../models/Journal');
const Analysis = require('../models/Analysis');
const DailyMetric = require('../models/DailyMetric');
const Suggestion = require('../models/Suggestion');
const mlClient = require('./mlClient');
const themesService = require('./themes');
const indices = require('./indices');
const suggestionsService = require('./suggestions');
const safety = require('./safety');

async function analyseJournal(journal) {
  const dayText = journal.dayText || '';
  const upsetText = journal.upsetText || '';
  const excitingText = journal.excitingText || '';

  const mlResult = await mlClient.analyse({ dayText, upsetText, excitingText });

  const sentenceResults = (mlResult.sentences || []).map((s) => ({
    prompt: s.prompt,
    sentenceNumber: s.sentenceNumber,
    scores: s.scores,
  }));

  const themes = themesService.detectThemesForPrompts([dayText, upsetText, excitingText]);
  const { emotionPercentages, toneSplit } = indices.computeJournalMetrics(
    sentenceResults,
    mlResult.thresholds
  );

  return Analysis.findOneAndUpdate(
    { journalId: journal._id },
    {
      $set: {
        journalId: journal._id,
        userId: journal.userId,
        sentenceResults,
        themes,
        emotionPercentages,
        toneSplit,
        modelVersion: mlResult.modelVersion,
        analysedAt: new Date(),
      },
    },
    { upsert: true, returnDocument: 'after', runValidators: true }
  );
}

async function recomputeDay(userId, localDate, { refreshFuture = true } = {}) {
  const journals = await Journal.find({ userId, localDate }).lean();

  if (journals.length > 0) {
    const journalIds = journals.map((j) => j._id);
    const analyses = await Analysis.find({ userId, journalId: { $in: journalIds } }).lean();

    const happinessValues = analyses.map((a) => indices.computeHappinessIndex(a.toneSplit));
    const tensionValues = analyses.map((a) => indices.computeTensionSignal(a.sentenceResults));
    const emotionPercentages = indices.averageMaps(
      analyses.map((a) => a.emotionPercentages),
      indices.GOEMOTIONS_LABELS
    );
    const toneSplit = indices.averageToneSplits(analyses.map((a) => a.toneSplit).filter(Boolean));
    const happinessIndex = indices.averageNumeric(happinessValues);
    const tensionSignal = indices.averageNumeric(tensionValues);

    const start7d = indices.addDays(localDate, -6);
    const activeDates = await Journal.distinct('localDate', {
      userId,
      localDate: { $gte: start7d, $lte: localDate },
    });
    const consistency = (activeDates.length / 7) * 100;

    await DailyMetric.findOneAndUpdate(
      { userId, localDate },
      {
        $set: {
          userId,
          localDate,
          journalCount: journals.length,
          emotionPercentages,
          toneSplit,
          happinessIndex,
          tensionSignal,
          consistency,
          formulaVersion: indices.FORMULA_VERSION,
        },
      },
      { upsert: true, returnDocument: 'after' }
    );

    const dayTexts = journals.flatMap((j) => [j.dayText, j.upsetText, j.excitingText]).filter(Boolean);
    const safetyResult = safety.checkCrisisLanguage(dayTexts);

    await Suggestion.deleteMany({ userId, localDate });
    if (safetyResult.status !== 'triggered') {
      const start14d = indices.addDays(localDate, -13);
      const recentJournals = await Journal.find({
        userId,
        localDate: { $gte: start14d, $lte: localDate },
      })
        .select('_id localDate')
        .lean();
      const recentAnalyses = recentJournals.length
        ? await Analysis.find({
            userId,
            journalId: { $in: recentJournals.map((j) => j._id) },
          })
            .select('journalId themes -_id')
            .lean()
        : [];

      const dateByJournal = new Map(recentJournals.map((j) => [String(j._id), j.localDate]));
      const themesByDay = new Map();
      for (const a of recentAnalyses) {
        const d = dateByJournal.get(String(a.journalId));
        if (!d) continue;
        if (!themesByDay.has(d)) themesByDay.set(d, new Set());
        for (const t of a.themes || []) themesByDay.get(d).add(t);
      }

      const recurringThemes = indices.computeRecurringThemes(
        Array.from(themesByDay.values()).map((s) => Array.from(s)),
        3
      );

      const generated = suggestionsService.buildSuggestions({
        safetyStatus: safetyResult.status,
        happinessIndex,
        tensionSignal,
        consistency,
        recurringThemes,
      });

      if (generated.length > 0) {
        await Suggestion.insertMany(
          generated.map((item) => ({
            userId,
            localDate,
            ruleId: item.ruleId,
            message: item.message,
            reason: item.reason,
          }))
        );
      }
    }
  }

  if (refreshFuture) {
    const endFuture = indices.addDays(localDate, 6);
    const futureMetrics = await DailyMetric.find({
      userId,
      localDate: { $gt: localDate, $lte: endFuture },
    })
      .select('localDate -_id')
      .lean();

    for (const item of futureMetrics) {
      await recomputeDay(userId, item.localDate, { refreshFuture: false });
    }
  }
}

module.exports = { analyseJournal, recomputeDay };
