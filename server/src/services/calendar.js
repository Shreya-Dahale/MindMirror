/**
 * OWNER: Shreya D.
 * getMonth(user, month "YYYY-MM") -> { month, days: [{ date, journalCount, quizTaken }] }
 * Filters all database queries by user._id and converts quiz timestamps using user.timezone.
 */

const Journal = require('../models/Journal');
const QuizResult = require('../models/QuizResult');
const { todayIn } = require('../utils/dates');

async function getMonth(user, month) {
  const [yearStr, monthStr] = month.split('-');
  const year = Number(yearStr);
  const mon = Number(monthStr);
  const daysInMonth = new Date(Date.UTC(year, mon, 0)).getUTCDate();

  const startDate = `${month}-01`;
  const endDate = `${month}-${String(daysInMonth).padStart(2, '0')}`;
  const timezone = user.timezone || 'Asia/Kolkata';

  // Widen UTC window by +/- 2 days when querying completedAt to cover all timezones
  const utcStart = new Date(Date.UTC(year, mon - 1, 1 - 2));
  const utcEnd = new Date(Date.UTC(year, mon - 1, daysInMonth + 3));

  const [journals, quizzes] = await Promise.all([
    Journal.find({
      userId: user._id,
      localDate: { $gte: startDate, $lte: endDate },
    })
      .select('localDate -_id')
      .lean(),
    QuizResult.find({
      userId: user._id,
      completedAt: { $gte: utcStart, $lte: utcEnd },
    })
      .select('completedAt -_id')
      .lean(),
  ]);

  const journalCounts = new Map();
  for (const j of journals) {
    journalCounts.set(j.localDate, (journalCounts.get(j.localDate) || 0) + 1);
  }

  const quizDates = new Set();
  for (const q of quizzes) {
    const localDate = todayIn(timezone, q.completedAt);
    if (localDate.startsWith(`${month}-`)) {
      quizDates.add(localDate);
    }
  }

  const days = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = `${month}-${String(day).padStart(2, '0')}`;
    days.push({
      date,
      journalCount: journalCounts.get(date) || 0,
      quizTaken: quizDates.has(date),
    });
  }

  return { month, days };
}

module.exports = { getMonth };
