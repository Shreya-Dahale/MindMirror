/**
 * OWNER: Shreya D.  STATUS: placeholder.
 * The single connection point between the journal routes and the analysis code.
 *
 * The crisis-language check is NOT done here. The journal controller runs
 * safety.js separately and first, so an analysis failure cannot hide its result.
 *
 * analyseJournal(journal) should:
 *   1. Send the answers to mlClient.analyse.
 *   2. Tag themes, then use indices.js for emotion percentages and tone split.
 *   3. Save one Analysis document (journalId, userId, results, modelVersion).
 *      Use an upsert on journalId, because two retries can run at the same time.
 *
 * recomputeDay(userId, localDate) should:
 *   1. Average all analysed journals of that date into one DailyMetric.
 *   2. Apply suggestions.js and save Suggestion documents.
 *   3. Also refresh later dates whose 7-day values include this date.
 *   The controller has already removed this date's old metric and suggestions.
 *
 * Throwing NotImplementedError keeps the journal saved with status "pending".
 * Any other error saves it with status "failed", so the user can retry.
 */
const { NotImplementedError } = require('../utils/errors');

async function analyseJournal(journal) {
  throw new NotImplementedError('Journal analysis');
}

async function recomputeDay(userId, localDate) {
  throw new NotImplementedError('Daily recalculation');
}

module.exports = { analyseJournal, recomputeDay };
