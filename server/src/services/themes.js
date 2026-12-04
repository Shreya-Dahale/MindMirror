/**
 * OWNER: Shreya D.
 * Keyword-based theme detection matching ml-service/app/themes.py.
 */

const THEMES = {
  studies: [
    'exam', 'exams', 'study', 'studies', 'studying', 'studied', 'college',
    'university', 'class', 'classes', 'assignment', 'assignments', 'project',
    'projects', 'test', 'tests', 'lecture', 'lectures', 'marks', 'grade',
    'grades', 'homework', 'syllabus', 'semester',
  ],
  work: [
    'job', 'jobs', 'work', 'working', 'worked', 'office', 'career',
    'meeting', 'meetings', 'manager', 'colleague', 'colleagues', 'boss',
    'company', 'internship', 'deadline', 'deadlines', 'client', 'clients',
    'team', 'salary',
  ],
  sleep: [
    'sleep', 'slept', 'sleeping', 'tired', 'insomnia', 'rest', 'rested',
    'nap', 'napped', 'exhausted', 'fatigue', 'bedtime', 'awake',
  ],
  health: [
    'health', 'healthy', 'exercise', 'exercised', 'gym', 'workout', 'pain',
    'doctor', 'medicine', 'sick', 'ill', 'headache', 'fever', 'walk',
    'walked', 'walking', 'diet', 'therapy',
  ],
  family: [
    'mother', 'father', 'mom', 'dad', 'parents', 'parent', 'family',
    'brother', 'sister', 'sibling', 'grandmother', 'grandfather', 'home',
  ],
  friends: [
    'friend', 'friends', 'buddy', 'classmate', 'classmates', 'roommate',
    'bestie', 'hangout',
  ],
  travel: [
    'travel', 'traveled', 'travelled', 'trip', 'trips', 'journey',
    'vacation', 'holiday', 'holidays', 'flight', 'train', 'metro',
    'bus', 'traffic', 'commute', 'airport',
  ],
  nature: [
    'nature', 'rain', 'rained', 'raining', 'forest', 'mountain',
    'mountains', 'beach', 'sunset', 'sunrise', 'garden', 'park',
    'trees', 'sky', 'weather', 'breeze',
  ],
  hobbies: [
    'music', 'movie', 'movies', 'game', 'games', 'gaming', 'painting',
    'reading', 'book', 'books', 'dance', 'dancing', 'drawing', 'football',
    'cricket', 'cooking', 'baked', 'baking', 'guitar', 'photography',
  ],
};

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const THEME_PATTERNS = Object.fromEntries(
  Object.entries(THEMES).map(([theme, keywords]) => [
    theme,
    new RegExp(`\\b(?:${keywords.map(escapeRegex).join('|')})\\b`, 'i'),
  ])
);

function detectThemes(text) {
  if (typeof text !== 'string' || !text.trim()) return ['other'];
  const detected = [];
  for (const [theme, pattern] of Object.entries(THEME_PATTERNS)) {
    if (pattern.test(text)) detected.push(theme);
  }
  return detected.length ? detected : ['other'];
}

function detectThemesForPrompts(texts) {
  const nonEmpty = (Array.isArray(texts) ? texts : [texts]).filter(
    (t) => typeof t === 'string' && t.trim().length > 0
  );
  if (!nonEmpty.length) return [];

  const found = [];
  for (const text of nonEmpty) {
    for (const theme of detectThemes(text)) {
      if (theme !== 'other' && !found.includes(theme)) {
        found.push(theme);
      }
    }
  }
  return found.length ? found : ['other'];
}

module.exports = { THEMES, detectThemes, detectThemesForPrompts };
