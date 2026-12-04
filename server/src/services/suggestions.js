/**
 * OWNER: Shreya D.
 * Pre-written, non-diagnostic reflection suggestions. The ML model never generates text.
 * - Crisis trigger: returns [] (normal suggestions stop; help resources are shown instead).
 * - At most two ordinary suggestions, each with a ruleId and a "why am I seeing this" reason.
 * - Works even if the user has never taken the WHO-5 quiz.
 */

function buildSuggestions(context = {}) {
  if (context.safetyStatus === 'triggered') {
    return [];
  }

  const suggestions = [];
  const {
    happinessIndex = null,
    tensionSignal = null,
    consistency = null,
    recurringThemes = [],
  } = context;

  if (typeof tensionSignal === 'number' && tensionSignal >= 45) {
    suggestions.push({
      ruleId: 'HIGH_TENSION_GROUNDING',
      message:
        'Try taking five slow breaths or stepping away from screens for ten minutes to give your mind a brief reset.',
      reason: `Tension-related signals in today's entry were elevated (${Math.round(tensionSignal)}/100).`,
    });
  }

  if (typeof happinessIndex === 'number' && happinessIndex < 40) {
    suggestions.push({
      ruleId: 'LOW_MOOD_CARE',
      message:
        'Consider doing one small, low-pressure comforting activity today or checking in with someone you trust.',
      reason: `Your positive-to-negative emotion balance was lower today (Happiness Index ${Math.round(happinessIndex)}/100).`,
    });
  }

  if (Array.isArray(recurringThemes) && recurringThemes.length > 0 && suggestions.length < 2) {
    const topTheme = recurringThemes[0];
    suggestions.push({
      ruleId: 'RECURRING_THEME_REFLECTION',
      message: `The topic "${topTheme}" has come up across several recent days. Writing one small step you can control around it may help clarify what feels heaviest.`,
      reason: `"${topTheme}" appeared in your journals on at least 3 distinct days recently.`,
    });
  }

  if (typeof consistency === 'number' && consistency > 0 && consistency < 45 && suggestions.length < 2) {
    suggestions.push({
      ruleId: 'CONSISTENCY_GENTLE_HABIT',
      message:
        'Even two short sentences on busy days can help you spot patterns over time without feeling like a chore.',
      reason: `You journaled on fewer than half of the last 7 days (${Math.round(consistency)}% consistency).`,
    });
  }

  if (typeof happinessIndex === 'number' && happinessIndex >= 65 && suggestions.length < 2) {
    suggestions.push({
      ruleId: 'POSITIVE_MOMENTUM_NOTE',
      message:
        'Notice one specific moment or habit from today that supported your mood so you can revisit it on harder days.',
      reason: `Your entry reflected a strongly positive emotional balance (Happiness Index ${Math.round(happinessIndex)}/100).`,
    });
  }

  return suggestions.slice(0, 2);
}

module.exports = { buildSuggestions };
