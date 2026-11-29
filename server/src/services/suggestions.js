/**
 * OWNER: Shreya D (rules). Message wording: Shreya J. STATUS: placeholder.
 * Suggestions are pre-written. The ML model never writes them.
 *  - Crisis trigger: stop normal suggestions and show help options.
 *  - At most two ordinary suggestions, each with a ruleId and a "why am I seeing this" reason.
 *  - WHO-5 messages are shown with the quiz result, apart from mood suggestions.
 *  - Journal suggestions must work even if the quiz is never taken.
 * The draft rule table is in section 4.5 of the project document.
 * The team must approve the wording before use.
 */
const { NotImplementedError } = require('../utils/errors');

function buildSuggestions(context) {
  throw new NotImplementedError('Suggestions');
}

module.exports = { buildSuggestions };
