// Route wiring is complete. The calculations are Shreya D's.
const indices = require('../services/indices');

async function getInsights(req, res) {
  const { from, to } = req.valid.query;
  res.json(await indices.getInsights(req.user._id, from, to));
}

module.exports = { getInsights };
