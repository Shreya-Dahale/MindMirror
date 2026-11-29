// Route wiring is complete. The calendar data is Shreya D's.
const calendar = require('../services/calendar');

async function getMonth(req, res) {
  const { month } = req.valid.query;
  res.json(await calendar.getMonth(req.user, month));
}

module.exports = { getMonth };
