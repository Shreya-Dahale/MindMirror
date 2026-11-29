# Data (owner: Shreya J)

## Training data: GoEmotions (simplified)
- Use the official train, validation and test splits and the 28 labels (27 emotions + neutral).
- Source: https://github.com/google-research/google-research/tree/master/goemotions
- Repository licence: Apache 2.0. Record the version and download date here.
- Limitation: Reddit comments are not private journals, and the source has demographic bias.

## Fields
| Field | Meaning |
|---|---|
| id | Unique example id |
| text | English comment; model input |
| labels | One or more of 28 labels, encoded as a 28-value vector of 0s and 1s |

## Rules
- Never use app users' journals as training data.
- Keep the fictional test set (`evaluation/`) out of training.
- The synthetic journal and quiz CSVs made earlier are for testing screens and code only,
  not for training or measuring accuracy.
