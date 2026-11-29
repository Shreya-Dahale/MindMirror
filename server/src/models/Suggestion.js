const { Schema, model } = require('mongoose');

const suggestionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    localDate: { type: String, required: true },
    ruleId: { type: String, required: true },
    message: { type: String, required: true },
    reason: { type: String, required: true },
  },
  { timestamps: true }
);
suggestionSchema.index({ userId: 1, localDate: 1 });

module.exports = model('Suggestion', suggestionSchema);
