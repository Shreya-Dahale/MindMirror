/**
 * OWNER: Shreya D.  STATUS: placeholder. NO CRISIS DETECTION EXISTS YET.
 * checkCrisisLanguage(texts) -> { status: 'triggered' | 'no_match' }
 *  - Check every journal separately and never average results.
 *  - Do not depend on the emotion model or the ML service.
 *  - Have the phrases and wording reviewed by a qualified mentor if possible.
 *  - It can miss risk. The Help button must always stay visible, and the app must
 *    never tell users that they are safe or at no risk.
 * Do not let real users write journals before this is built and reviewed.
 */
const { NotImplementedError } = require('../utils/errors');

function checkCrisisLanguage(texts) {
  throw new NotImplementedError('Crisis-language check');
}

module.exports = { checkCrisisLanguage };
