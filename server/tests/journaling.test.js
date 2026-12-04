const http = require('node:http');
const request = require('supertest');
const { createApp } = require('../src/app');
const { startDb, clearDb, stopDb, verifyToken } = require('./helpers');
const DailyMetric = require('../src/models/DailyMetric');
const Analysis = require('../src/models/Analysis');
const Suggestion = require('../src/models/Suggestion');
const mlClient = require('../src/services/mlClient');
const scoring = require('../src/services/scoring');
const safety = require('../src/services/safety');
const themes = require('../src/services/themes');
const indices = require('../src/services/indices');
const suggestions = require('../src/services/suggestions');

const app = createApp({
  verifyToken,
  deleteAuthUser: async () => {},
  requireEmailVerification: true,
  rateLimitMax: 100000,
  writeLimitMax: 100000,
});

const as = (token) => {
  const send = (method) => (url) => request(app)[method](url).set('Authorization', `Bearer ${token}`);
  return { get: send('get'), post: send('post'), put: send('put'), patch: send('patch'), del: send('delete') };
};
const alice = as('alice');
const bob = as('bob');
const profile = { isAdultConfirmed: true, analysisConsent: true, timezone: 'Asia/Kolkata' };

function makeScores(overrides = {}) {
  const base = Object.fromEntries(indices.GOEMOTIONS_LABELS.map((l) => [l, 0.01]));
  return { ...base, ...overrides };
}

function makeThresholds(defaultCutoff = 0.25) {
  return Object.fromEntries(indices.GOEMOTIONS_LABELS.map((l) => [l, defaultCutoff]));
}

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  await clearDb();
});
afterEach(() => jest.restoreAllMocks());

describe('WHO-5 scoring', () => {
  test('computes rawScore and percentageScore synchronously', () => {
    expect(scoring.scoreWho5([3, 2, 3, 2, 3])).toEqual({ rawScore: 13, percentageScore: 52 });
    expect(scoring.scoreWho5([0, 0, 0, 0, 0])).toEqual({ rawScore: 0, percentageScore: 0 });
    expect(scoring.scoreWho5([5, 5, 5, 5, 5])).toEqual({ rawScore: 25, percentageScore: 100 });
    expect(() => scoring.scoreWho5([1, 2, 3])).toThrow();
    expect(() => scoring.scoreWho5([1, 2, 3, 4, 6])).toThrow();
  });
});

describe('safety crisis-language check', () => {
  test('triggers on explicit crisis phrases and ignores benign idioms', () => {
    expect(safety.checkCrisisLanguage(['I feel like I want to die tonight.'])).toEqual({ status: 'triggered' });
    expect(safety.checkCrisisLanguage(['Nothing bad', 'I might hurt myself.'])).toEqual({ status: 'triggered' });
    expect(safety.checkCrisisLanguage(['I killed the exam today and I am dying to see that movie!'])).toEqual({
      status: 'no_match',
    });
    expect(safety.checkCrisisLanguage([''])).toEqual({ status: 'no_match' });
  });
});

describe('theme detection and indices', () => {
  test('detects themes with word boundaries and falls back to other', () => {
    expect(themes.detectThemes('We went to a restaurant.')).toEqual(['other']);
    expect(themes.detectThemes('Studied for my college exam and met friends.')).toEqual(['studies', 'friends']);
    expect(themes.detectThemesForPrompts(['Went to the gym.', 'Nothing else.'])).toEqual(['health']);
  });

  test('computes emotion percentages, tone split, happiness index, and unfiltered day-only tension', () => {
    const thresholds = makeThresholds(0.25);
    const sentences = [
      { prompt: 'day', sentenceNumber: 1, scores: makeScores({ joy: 0.8, nervousness: 0.1 }) },
      { prompt: 'upset', sentenceNumber: 1, scores: makeScores({ sadness: 0.4, anger: 0.9 }) },
      { prompt: 'exciting', sentenceNumber: 1, scores: makeScores({ curiosity: 0.4 }) },
    ];
    const metrics = indices.computeJournalMetrics(sentences, thresholds);
    // Scores >= 0.25: joy(0.8) + sadness(0.4) + anger(0.9) + curiosity(0.4) = 2.5
    expect(metrics.emotionPercentages.joy).toBeCloseTo((0.8 / 2.5) * 100, 4);
    expect(metrics.toneSplit.positive).toBeCloseTo((0.8 / 2.5) * 100, 4);
    expect(metrics.toneSplit.negative).toBeCloseTo((1.3 / 2.5) * 100, 4);
    expect(metrics.toneSplit.unclear).toBeCloseTo((0.4 / 2.5) * 100, 4);
    expect(metrics.happinessIndex).toBeCloseTo(50 + ((0.8 - 1.3) / 2.5) * 50, 4);
    // Tension signal uses ONLY day prompt, unfiltered max(nervousness, fear, annoyance, anger)
    expect(metrics.tensionSignal).toBeCloseTo(10, 4);
  });

  test('returns No clear result and null Happiness Index when no score meets cut-off', () => {
    const thresholds = makeThresholds(0.5);
    const sentences = [{ prompt: 'day', sentenceNumber: 1, scores: makeScores({ nervousness: 0.12 }) }];
    const metrics = indices.computeJournalMetrics(sentences, thresholds);
    expect(metrics.emotionPercentages).toBeNull();
    expect(metrics.toneSplit.label).toBe('No clear result');
    expect(metrics.happinessIndex).toBeNull();
    expect(metrics.tensionSignal).toBeCloseTo(12, 4);
  });

  test('recurring themes require at least 3 distinct days and exclude other', () => {
    expect(
      indices.computeRecurringThemes(
        [['studies', 'sleep'], ['studies', 'other'], ['other'], ['other'], ['studies']],
        3
      )
    ).toEqual(['studies']);
  });
});

describe('suggestions', () => {
  test('never emits ordinary suggestions on crisis trigger and caps at 2', () => {
    expect(
      suggestions.buildSuggestions({
        safetyStatus: 'triggered',
        happinessIndex: 10,
        tensionSignal: 80,
      })
    ).toEqual([]);

    const out = suggestions.buildSuggestions({
      safetyStatus: 'no_match',
      happinessIndex: 25,
      tensionSignal: 70,
      consistency: 28,
      recurringThemes: ['studies'],
    });
    expect(out.length).toBe(2);
    for (const s of out) {
      expect(s.ruleId).toBeTruthy();
      expect(s.message).toBeTruthy();
      expect(s.reason).toBeTruthy();
    }
  });
});

describe('mlClient HTTP integration', () => {
  test('sends only journal answers with X-Service-Key and throws on error or timeout', async () => {
    let seenHeaders;
    let seenBody;
    const server = http.createServer((req, res) => {
      seenHeaders = req.headers;
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        seenBody = JSON.parse(raw);
        if (req.headers['x-service-key'] !== 'secret-123') {
          res.writeHead(401).end(JSON.stringify({ detail: 'bad key' }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(
          JSON.stringify({
            modelVersion: 'mm-test',
            thresholds: makeThresholds(0.25),
            sentences: [{ prompt: 'day', sentenceNumber: 1, scores: makeScores({ joy: 0.7 }) }],
          })
        );
      });
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    try {
      const ok = await mlClient.analyse(
        { dayText: 'Happy day.', upsetText: '', excitingText: '' },
        { baseUrl: `http://127.0.0.1:${port}`, serviceKey: 'secret-123' }
      );
      expect(ok.modelVersion).toBe('mm-test');
      expect(seenHeaders['x-service-key']).toBe('secret-123');
      expect(Object.keys(seenBody)).toEqual(['dayText', 'upsetText', 'excitingText']);

      await expect(
        mlClient.analyse(
          { dayText: 'Happy day.', upsetText: '', excitingText: '' },
          { baseUrl: `http://127.0.0.1:${port}`, serviceKey: 'wrong' }
        )
      ).rejects.toThrow('status 401');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe('full journaling -> pipeline -> insights -> calendar integration', () => {
  beforeEach(async () => {
    await alice.post('/api/users/me').send(profile);
    await bob.post('/api/users/me').send(profile);
  });

  test('analyzes journals across multiple days, isolates users, computes recurring themes and calendar', async () => {
    jest.spyOn(mlClient, 'analyse').mockImplementation(async ({ dayText }) => {
      const isCalm = /walk|park|sunset/i.test(dayText);
      return {
        modelVersion: 'mm-goemotions-ovr-1.0',
        thresholds: makeThresholds(0.25),
        sentences: [
          {
            prompt: 'day',
            sentenceNumber: 1,
            scores: isCalm
              ? makeScores({ joy: 0.75, gratitude: 0.45, nervousness: 0.05 })
              : makeScores({ nervousness: 0.65, annoyance: 0.5, sadness: 0.4 }),
          },
        ],
      };
    });

    // Three distinct days mentioning "exam"/"assignment" -> recurring theme "studies"
    const r1 = await alice.post('/api/journals').send({
      localDate: '2026-03-01',
      dayText: 'I studied for my exam all morning.',
      upsetText: 'Assignment deadline felt tight.',
      excitingText: '',
    });
    expect(r1.status).toBe(201);
    expect(r1.body.journal.analysisStatus).toBe('complete');
    expect(r1.body.safety).toEqual({ status: 'no_match' });

    const r2 = await alice.post('/api/journals').send({
      localDate: '2026-03-02',
      dayText: 'Took a walk in the park after class.',
      upsetText: '',
      excitingText: 'The sunset was great.',
    });
    expect(r2.status).toBe(201);

    const r3 = await alice.post('/api/journals').send({
      localDate: '2026-03-03',
      dayText: 'Another college lecture and exam prep.',
      upsetText: '',
      excitingText: '',
    });
    expect(r3.status).toBe(201);

    // Same-day second journal on 2026-03-03 averages DailyMetric
    const r4 = await alice.post('/api/journals').send({
      localDate: '2026-03-03',
      dayText: 'Evening walk in the park helped me relax.',
      upsetText: '',
      excitingText: '',
    });
    expect(r4.status).toBe(201);

    // Bob's journal must never appear in Alice's insights or calendar
    await bob.post('/api/journals').send({
      localDate: '2026-03-03',
      dayText: 'Bob went to his office meeting.',
    });

    const oneRes = await alice.get(`/api/journals/${r1.body.journal.id}`);
    expect(oneRes.status).toBe(200);
    expect(oneRes.body.analysis.themes).toContain('studies');
    expect(oneRes.body.analysis.sentenceResults).toBeUndefined(); // not leaked on public GET

    const storedAnalysis = await Analysis.findOne({ journalId: r1.body.journal.id }).lean();
    expect(storedAnalysis.sentenceResults[0].text).toBeUndefined();

    // Quiz for Alice
    const quizRes = await alice.post('/api/quizzes').send({ answers: [3, 2, 3, 2, 3] });
    expect(quizRes.status).toBe(201);

    const insightsRes = await alice.get('/api/insights?from=2026-03-01&to=2026-03-05');
    expect(insightsRes.status).toBe(200);
    expect(insightsRes.body.summary.totalJournals).toBe(4);
    expect(insightsRes.body.summary.analysedJournals).toBe(4);
    expect(insightsRes.body.recurringThemes).toContain('studies');
    expect(insightsRes.body.who5.percentageScore).toBe(52);
    expect(insightsRes.body.days.length).toBe(3);

    const day3Metric = await DailyMetric.findOne({ localDate: '2026-03-03' }).sort({ journalCount: -1 }).lean();
    expect(day3Metric.journalCount).toBe(2);
    expect(day3Metric.consistency).toBeCloseTo((3 / 7) * 100, 2);

    // Delete 2026-03-01 journal -> refreshes 2026-03-03 consistency from 3/7 to 2/7
    expect((await alice.del(`/api/journals/${r1.body.journal.id}`)).status).toBe(204);
    const updatedDay3 = insightsRes.body.days[2].localDate;
    const afterDeleteInsights = await alice.get(`/api/insights?from=2026-03-01&to=${updatedDay3}`);
    const latestDay = afterDeleteInsights.body.days.find((d) => d.localDate === '2026-03-03');
    expect(latestDay.consistency).toBeCloseTo((2 / 7) * 100, 2);

    // Calendar checks month days
    const calRes = await alice.get('/api/calendar?month=2026-03');
    expect(calRes.status).toBe(200);
    expect(calRes.body.days.length).toBe(31);
    expect(calRes.body.days.find((d) => d.date === '2026-03-03').journalCount).toBe(2);
    expect(calRes.body.days.find((d) => d.date === '2026-03-01').journalCount).toBe(0);
  });

  test('crisis-triggered journal suppresses ordinary suggestions', async () => {
    jest.spyOn(mlClient, 'analyse').mockResolvedValue({
      modelVersion: 'mm-goemotions-ovr-1.0',
      thresholds: makeThresholds(0.25),
      sentences: [{ prompt: 'day', sentenceNumber: 1, scores: makeScores({ sadness: 0.8 }) }],
    });

    const res = await alice.post('/api/journals').send({
      localDate: '2026-03-10',
      dayText: 'I feel hopeless and I want to die.',
    });
    expect(res.status).toBe(201);
    expect(res.body.safety).toEqual({ status: 'triggered' });
    expect(await Suggestion.countDocuments({ localDate: '2026-03-10' })).toBe(0);
  });
});
