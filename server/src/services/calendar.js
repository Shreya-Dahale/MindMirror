/**
 * OWNER: Shreya D.  STATUS: placeholder.
 * getMonth(user, month "YYYY-MM") -> { month, days: [{ date, journalCount, quizTaken }] }
 *  - Read Journal and QuizResult, always filtering by user._id.
 *  - Journals already have localDate. Convert quiz completedAt using user.timezone.
 */
const { NotImplementedError } = require('../utils/errors');

async function getMonth(user, month) {
  throw new NotImplementedError('Calendar data');
}

module.exports = { getMonth };
