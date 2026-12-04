/**
 * OWNER: Shreya D.
 * Experimental emotional indicators & insights aggregation (not a clinical diagnosis;
 * only WHO-5 is an established measure). Round only for display.
 */

const Journal = require('../models/Journal');
const Analysis = require('../models/Analysis');
const DailyMetric = require('../models/DailyMetric');
const Suggestion = require('../models/Suggestion');
const QuizResult = require('../models/QuizResult');

const FORMULA_VERSION = 'mm-indices-1.0';

const GOEMOTIONS_LABELS = [
  'admiration', 'amusement', 'anger', 'annoyance', 'approval', 'caring',
  'confusion', 'curiosity', 'desire', 'disappointment', 'disapproval',
  'disgust', 'embarrassment', 'excitement', 'fear', 'gratitude', 'grief',
  'joy', 'love', 'nervousness', 'optimism', 'pride', 'realization',
  'relief', 'remorse', 'sadness', 'surprise', 'neutral',
];

const POSITIVE_EMOTIONS = new Set([
  'admiration', 'amusement', 'approval', 'caring', 'desire', 'excitement',
  'gratitude', 'joy', 'love', 'optimism', 'pride', 'relief',
]);

const NEGATIVE_EMOTIONS = new Set([
  'anger', 'annoyance', 'disappointment', 'disapproval', 'disgust',
  'embarrassment', 'fear', 'grief', 'nervousness', 'remorse', 'sadness',
]);

const UNCLEAR_EMOTIONS = new Set(['confusion', 'curiosity', 'realization', 'surprise']);
const TENSION_EMOTIONS = ['nervousness', 'fear', 'annoyance', 'anger'];

function addDays(localDate, deltaDays) {
  const date = new Date(`${localDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return date.toISOString().slice(0, 10);
}

function roundDisplay(value, decimals = 2) {
  if (typeof value !== 'number' || Number.isNaN(value)) return null;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function computeEmotionPercentages(sentences, thresholds = {}) {
  if (!Array.isArray(sentences) || sentences.length === 0) return null;

  const totals = Object.fromEntries(GOEMOTIONS_LABELS.map((l) => [l, 0]));
  let grandTotal = 0;

  for (const sentence of sentences) {
    const scores = sentence?.scores || {};
    for (const label of GOEMOTIONS_LABELS) {
      const score = Number(scores[label] ?? 0);
      const cutoff = Number(thresholds[label] ?? 0.4);
      if (score >= cutoff) {
        totals[label] += score;
        grandTotal += score;
      }
    }
  }

  if (grandTotal <= 0) return null;

  const percentages = {};
  for (const label of GOEMOTIONS_LABELS) {
    percentages[label] = (totals[label] / grandTotal) * 100;
  }
  return percentages;
}

function computeToneSplit(emotionPercentages) {
  if (!emotionPercentages) {
    return {
      label: 'No clear result',
      positive: null,
      negative: null,
      neutral: null,
      unclear: null,
    };
  }

  let positive = 0;
  let negative = 0;
  let neutral = 0;
  let unclear = 0;

  for (const [label, pct] of Object.entries(emotionPercentages)) {
    const value = Number(pct || 0);
    if (POSITIVE_EMOTIONS.has(label)) positive += value;
    else if (NEGATIVE_EMOTIONS.has(label)) negative += value;
    else if (UNCLEAR_EMOTIONS.has(label)) unclear += value;
    else if (label === 'neutral') neutral += value;
  }

  return { positive, negative, neutral, unclear };
}

function computeHappinessIndex(toneSplit) {
  if (!toneSplit || typeof toneSplit.positive !== 'number' || typeof toneSplit.negative !== 'number') {
    return null;
  }
  return Math.max(0, Math.min(100, 50 + (toneSplit.positive - toneSplit.negative) / 2));
}

function computeTensionSignal(sentences) {
  if (!Array.isArray(sentences) || sentences.length === 0) return null;
  const daySentences = sentences.filter((s) => s?.prompt === 'day');
  if (daySentences.length === 0) return null;

  let sumMax = 0;
  for (const sentence of daySentences) {
    const scores = sentence?.scores || {};
    let maxScore = 0;
    for (const label of TENSION_EMOTIONS) {
      const val = Number(scores[label] ?? 0);
      if (val > maxScore) maxScore = val;
    }
    sumMax += maxScore;
  }

  return (sumMax / daySentences.length) * 100;
}

function computeJournalMetrics(sentences, thresholds) {
  const emotionPercentages = computeEmotionPercentages(sentences, thresholds);
  const toneSplit = computeToneSplit(emotionPercentages);
  const happinessIndex = computeHappinessIndex(toneSplit);
  const tensionSignal = computeTensionSignal(sentences);
  return { emotionPercentages, toneSplit, happinessIndex, tensionSignal };
}

function averageNumeric(values) {
  const valid = values.filter((v) => typeof v === 'number' && !Number.isNaN(v));
  if (valid.length === 0) return null;
  return valid.reduce((sum, v) => sum + v, 0) / valid.length;
}

function averageMaps(maps, keys) {
  const valid = maps.filter((m) => m && typeof m === 'object');
  if (valid.length === 0) return null;
  const out = {};
  for (const key of keys) {
    const avg = averageNumeric(valid.map((m) => m[key]));
    out[key] = avg === null ? 0 : avg;
  }
  return out;
}

function averageToneSplits(splits) {
  const valid = splits.filter(
    (s) => s && typeof s.positive === 'number' && typeof s.negative === 'number'
  );
  if (valid.length === 0) {
    return splits.length > 0
      ? { label: 'No clear result', positive: null, negative: null, neutral: null, unclear: null }
      : null;
  }
  return averageMaps(valid, ['positive', 'negative', 'neutral', 'unclear']);
}

function computeRecurringThemes(dailyThemeArrays, minDays = 3) {
  const dayCounts = new Map();
  for (const themes of dailyThemeArrays) {
    if (!Array.isArray(themes)) continue;
    for (const theme of new Set(themes)) {
      if (!theme || theme === 'other') continue;
      dayCounts.set(theme, (dayCounts.get(theme) || 0) + 1);
    }
  }
  return Array.from(dayCounts.entries())
    .filter(([, count]) => count >= minDays)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([theme]) => theme);
}

function formatEmotionPercentages(map) {
  if (!map) return null;
  return Object.fromEntries(
    Object.entries(map).map(([k, v]) => [k, roundDisplay(v, 2)])
  );
}

function formatToneSplit(split) {
  if (!split) return null;
  if (split.positive === null) return split;
  return {
    positive: roundDisplay(split.positive, 2),
    negative: roundDisplay(split.negative, 2),
    neutral: roundDisplay(split.neutral, 2),
    unclear: roundDisplay(split.unclear, 2),
  };
}

async function getInsights(userId, from, to) {
  const [metrics, journals, suggestions, latestQuiz] = await Promise.all([
    DailyMetric.find({ userId, localDate: { $gte: from, $lte: to } })
      .sort({ localDate: 1 })
      .lean(),
    Journal.find({ userId, localDate: { $gte: from, $lte: to } })
      .select('_id localDate analysisStatus')
      .lean(),
    Suggestion.find({ userId, localDate: { $gte: from, $lte: to } })
      .sort({ localDate: -1, createdAt: 1 })
      .lean(),
    QuizResult.findOne({ userId }).sort({ completedAt: -1 }).lean(),
  ]);

  const journalDateMap = new Map(journals.map((j) => [String(j._id), j.localDate]));
  const analyses = journals.length
    ? await Analysis.find({
        userId,
        journalId: { $in: journals.map((j) => j._id) },
      })
        .select('journalId themes emotionPercentages toneSplit modelVersion analysedAt -_id')
        .lean()
    : [];

  const themesByDate = new Map();
  const themeEntryCounts = new Map();
  for (const a of analyses) {
    const date = journalDateMap.get(String(a.journalId));
    if (!date) continue;
    if (!themesByDate.has(date)) themesByDate.set(date, new Set());
    for (const theme of a.themes || []) {
      if (!theme) continue;
      themesByDate.get(date).add(theme);
      themeEntryCounts.set(theme, (themeEntryCounts.get(theme) || 0) + 1);
    }
  }

  const dailyThemeLists = Array.from(themesByDate.values()).map((set) => Array.from(set));
  const recurringThemes = computeRecurringThemes(dailyThemeLists, 3);

  const themeDayCounts = new Map();
  for (const set of themesByDate.values()) {
    for (const theme of set) {
      themeDayCounts.set(theme, (themeDayCounts.get(theme) || 0) + 1);
    }
  }

  const themes = Array.from(themeEntryCounts.entries())
    .map(([theme, count]) => ({
      theme,
      count,
      days: themeDayCounts.get(theme) || 0,
    }))
    .sort((a, b) => b.days - a.days || b.count - a.count || a.theme.localeCompare(b.theme));

  const avgEmotionMap = averageMaps(
    metrics.map((m) => m.emotionPercentages),
    GOEMOTIONS_LABELS
  );
  const avgTone = averageToneSplits(metrics.map((m) => m.toneSplit).filter(Boolean));
  const avgHappiness = averageNumeric(metrics.map((m) => m.happinessIndex));
  const avgTension = averageNumeric(metrics.map((m) => m.tensionSignal));
  const latestConsistency = metrics.length ? metrics[metrics.length - 1].consistency : null;

  const latestSuggestionDate = suggestions.length ? suggestions[0].localDate : null;
  const latestSuggestions = latestSuggestionDate
    ? suggestions
        .filter((s) => s.localDate === latestSuggestionDate)
        .slice(0, 2)
        .map((s) => ({
          localDate: s.localDate,
          ruleId: s.ruleId,
          message: s.message,
          reason: s.reason,
        }))
    : [];

  return {
    range: { from, to },
    summary: {
      totalJournals: journals.length,
      analysedJournals: analyses.length,
      averageHappinessIndex: roundDisplay(avgHappiness, 2),
      averageTensionSignal: roundDisplay(avgTension, 2),
      latestConsistency: roundDisplay(latestConsistency, 2),
      emotionPercentages: formatEmotionPercentages(avgEmotionMap),
      toneSplit: formatToneSplit(avgTone),
    },
    days: metrics.map((m) => ({
      localDate: m.localDate,
      journalCount: m.journalCount,
      happinessIndex: roundDisplay(m.happinessIndex, 2),
      tensionSignal: roundDisplay(m.tensionSignal, 2),
      consistency: roundDisplay(m.consistency, 2),
      toneSplit: formatToneSplit(m.toneSplit),
      emotionPercentages: formatEmotionPercentages(m.emotionPercentages),
      formulaVersion: m.formulaVersion,
    })),
    themes,
    recurringThemes,
    suggestions: latestSuggestions,
    who5: latestQuiz
      ? {
          rawScore: latestQuiz.rawScore,
          percentageScore: latestQuiz.percentageScore,
          below50: latestQuiz.percentageScore < 50,
          questionnaireVersion: latestQuiz.questionnaireVersion,
          completedAt: latestQuiz.completedAt,
        }
      : null,
  };
}

module.exports = {
  FORMULA_VERSION,
  GOEMOTIONS_LABELS,
  POSITIVE_EMOTIONS,
  NEGATIVE_EMOTIONS,
  UNCLEAR_EMOTIONS,
  TENSION_EMOTIONS,
  addDays,
  roundDisplay,
  computeEmotionPercentages,
  computeToneSplit,
  computeHappinessIndex,
  computeTensionSignal,
  computeJournalMetrics,
  computeRecurringThemes,
  averageNumeric,
  averageMaps,
  averageToneSplits,
  getInsights,
};
