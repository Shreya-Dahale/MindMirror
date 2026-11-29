// [Shreya J] Removes every database record that belongs to one account.
// If you add a collection that stores user data, add it here too.
const User = require('../models/User');
const Journal = require('../models/Journal');
const Analysis = require('../models/Analysis');
const DailyMetric = require('../models/DailyMetric');
const Suggestion = require('../models/Suggestion');
const QuizResult = require('../models/QuizResult');

async function deleteUserData(authUid) {
  const user = await User.findOne({ authUid });
  if (!user) return;
  // Block new requests before deleting anything.
  await User.updateOne({ _id: user._id }, { deletionRequestedAt: new Date() });
  const mine = { userId: user._id };
  const sweep = async () => {
    for (const Model of [Analysis, DailyMetric, Suggestion, QuizResult, Journal]) {
      await Model.deleteMany(mine);
    }
  };
  await sweep();
  await sweep(); // catches records written by requests that were already running
  // The profile goes last, so a retry can still find any records left behind.
  await User.deleteOne({ _id: user._id });
}

module.exports = { deleteUserData };
