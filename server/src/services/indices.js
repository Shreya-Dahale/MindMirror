/**
 * OWNER: Shreya D.  STATUS: placeholder.
 * Only WHO-5 is an established measure. These indicators are experimental.
 *
 * Emotion percentages (all answered prompts, sentence by sentence):
 *   - Keep a score only if it reaches that label's cut-off; otherwise use 0.
 *   - Label % = label total / total of all labels x 100.
 *   - Tone split = positive, negative, neutral and unclear shares.
 *     Unclear: confusion, curiosity, realization, surprise.
 *   - If nothing passes: "No clear result" and no Happiness Index.
 * Happiness Index = 50 + (positive % - negative %) / 2
 * Tension signal  = dayText only: for each sentence take the highest of nervousness,
 *                   fear, annoyance and anger (unfiltered); average, then x 100.
 * Consistency     = days with a journal in the last 7 days / 7 x 100
 * Several journals in a day: calculate each one, then average those with a value.
 * Round only for display.
 *
 * getInsights(userId, from, to) returns data for GET /api/insights.
 * Every database query MUST filter by userId. Consider limiting the date range.
 */
const { NotImplementedError } = require('../utils/errors');

async function getInsights(userId, from, to) {
  throw new NotImplementedError('Insights');
}

module.exports = { getInsights };
