/**
 * OWNER: Shreya D.
 * Rule-based crisis-language check. Independent of the ML service.
 * Never logs journal text. Can miss risk, so the Help button must always remain visible.
 */

const CRISIS_PATTERNS = [
  /\b(?:kill|harm|hurt|cut|cutting)\s+myself\b/i,
  /\b(?:end|take)\s+my\s+(?:own\s+)?life\b/i,
  /\b(?:commit\s+suicide|suicidal|self[- ]harm|overdose)\b/i,
  /\b(?:want|wish|going|ready|plan|planning)\s+to\s+die\b/i,
  /\bwish\s+i\s+(?:was|were)\s+dead\b/i,
  /\bbetter\s+off\s+dead\b/i,
  /\b(?:no\s+reason\s+to\s+live|don'?t\s+want\s+to\s+live|do\s+not\s+want\s+to\s+live|can'?t\s+go\s+on\s+living|cannot\s+go\s+on\s+living)\b/i,
  /\b(?:ready|planning)\s+to\s+end\s+(?:it\s+all|my\s+life)\b/i,
  /\b(?:wish\s+i\s+(?:wouldn'?t|would\s+not|didn'?t|did\s+not)\s+wake\s+up|hope\s+i\s+(?:don'?t|do\s+not)\s+wake\s+up)\b/i,
  /\bgoodbye\s+forever\b/i,
];

function normalizeText(text) {
  return String(text)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function checkCrisisLanguage(texts) {
  const list = Array.isArray(texts) ? texts : [texts];
  for (const raw of list) {
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const normalized = normalizeText(raw);
    if (CRISIS_PATTERNS.some((pattern) => pattern.test(normalized))) {
      return { status: 'triggered' };
    }
  }
  return { status: 'no_match' };
}

module.exports = { checkCrisisLanguage };
