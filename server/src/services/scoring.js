/**
 * OWNER: Shreya D.  STATUS: placeholder.
 * scoreWho5(answers): five whole numbers from 0 to 5 (already validated by the route).
 *   rawScore        = sum of answers (0 to 25)
 *   percentageScore = rawScore x 4   (0 to 100)
 *   Example: [3,2,3,2,3] -> { rawScore: 13, percentageScore: 52 }
 * Keep this function synchronous. Below 50 suggests further assessment. It is NOT a diagnosis.
 */
const { NotImplementedError } = require('../utils/errors');

function scoreWho5(answers) {
  throw new NotImplementedError('WHO-5 scoring');
}

module.exports = { scoreWho5 };
