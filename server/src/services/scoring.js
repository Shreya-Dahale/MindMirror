/**
 * OWNER: Shreya D.
 * WHO-5 Well-Being Index scoring (synchronous, non-diagnostic).
 *   rawScore        = sum of 5 answers (0..25)
 *   percentageScore = rawScore * 4     (0..100)
 * Below 50 suggests further assessment; it is NOT a diagnosis.
 */

function scoreWho5(answers) {
  if (!Array.isArray(answers) || answers.length !== 5) {
    throw new Error('WHO-5 requires exactly five answers.');
  }

  let rawScore = 0;
  for (const val of answers) {
    if (!Number.isInteger(val) || val < 0 || val > 5) {
      throw new Error('Each WHO-5 answer must be an integer from 0 to 5.');
    }
    rawScore += val;
  }

  return {
    rawScore,
    percentageScore: rawScore * 4,
  };
}

module.exports = { scoreWho5 };
