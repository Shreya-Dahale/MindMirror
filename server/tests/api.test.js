const request = require('supertest');
const { createApp } = require('../src/app');
const { startDb, clearDb, stopDb, verifyToken } = require('./helpers');
const User = require('../src/models/User');
const Journal = require('../src/models/Journal');
const Analysis = require('../src/models/Analysis');
const QuizResult = require('../src/models/QuizResult');
const DailyMetric = require('../src/models/DailyMetric');
const Suggestion = require('../src/models/Suggestion');
const pipeline = require('../src/services/analysisPipeline');
const safety = require('../src/services/safety');
const scoring = require('../src/services/scoring');
const env = require('../src/config/env');

const deleted = [];
const build = (extra = {}) =>
  createApp({
    verifyToken,
    deleteAuthUser: async (uid) => deleted.push(uid),
    requireEmailVerification: true,
    rateLimitMax: 100000,
    writeLimitMax: 100000,
    ...extra,
  });
const app = build();

const as = (token) => {
  const send = (method) => (url) => request(app)[method](url).set('Authorization', `Bearer ${token}`);
  return { get: send('get'), post: send('post'), put: send('put'), patch: send('patch'), del: send('delete') };
};
const alice = as('alice');
const bob = as('bob');
const profile = { isAdultConfirmed: true, analysisConsent: true };
const makeProfile = (who, extra = {}) => who.post('/api/users/me').send({ ...profile, ...extra });
const entry = { dayText: 'I walked to class.', upsetText: '', excitingText: 'The sunset.' };

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => { await clearDb(); deleted.length = 0; });
afterEach(() => jest.restoreAllMocks());

const ID = 'a'.repeat(24);
const ROUTES = [
  ['post', '/api/users/me'], ['get', '/api/users/me'], ['patch', '/api/users/me'], ['delete', '/api/users/me'],
  ['post', '/api/journals'], ['get', '/api/journals'], ['get', `/api/journals/${ID}`],
  ['put', `/api/journals/${ID}`], ['delete', `/api/journals/${ID}`], ['post', `/api/journals/${ID}/analyze`],
  ['post', '/api/quizzes'], ['get', '/api/quizzes'],
  ['get', '/api/insights?from=2026-01-01&to=2026-01-31'], ['get', '/api/calendar?month=2026-01'],
];

describe('authentication', () => {
  test.each(ROUTES)('%s %s needs a valid token', async (method, url) => {
    const none = await request(app)[method](url);
    expect(none.status).toBe(401);
    expect(none.body.error.code).toBe('AUTH_REQUIRED');
    const forged = await as('forged')[method === 'delete' ? 'del' : method](url);
    expect(forged.status).toBe(401);
  });

  test.each([['expired', 401], ['revoked', 401], ['unverified', 403], ['anonymous', 403], ['outage', 503]])(
    '%s token is refused with %i', async (token, status) => {
      expect((await as(token).get('/api/users/me')).status).toBe(status);
    });

  test('a malformed Authorization header is refused', async () => {
    for (const header of ['alice', 'Basic alice', 'Bearer', 'Bearer alice extra']) {
      expect((await request(app).get('/api/users/me').set('Authorization', header)).status).toBe(401);
    }
  });

  test('a token in the URL is ignored', async () => {
    expect((await request(app).get('/api/users/me?token=alice')).status).toBe(401);
  });

  test('Google sign-in works', async () => {
    expect((await makeProfile(as('google'))).status).toBe(201);
  });
});

describe('profiles', () => {
  test('identity and email come from the token; duplicates are refused', async () => {
    const res = await makeProfile(alice);
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('alice@example.com');
    expect(res.body.user.consentAt).toBeTruthy();
    expect(res.body.user.authUid).toBeUndefined();
    expect((await makeProfile(alice)).status).toBe(409);
  });

  test.each([{ authUid: 'bob' }, { email: 'x@y.com' }, { _id: ID }, { consentAt: '2020-01-01' }, { deletionRequestedAt: null }])(
    'protected field %p is rejected', async (extra) => {
      await makeProfile(alice);
      expect((await alice.patch('/api/users/me').send(extra)).status).toBe(400);
      await clearDb();
      expect((await makeProfile(alice, extra)).status).toBe(400);
    });

  test('bad values are rejected', async () => {
    expect((await makeProfile(alice, { timezone: 'Mars/Base' })).status).toBe(400);
    expect((await makeProfile(alice, { isAdultConfirmed: 'true' })).status).toBe(400);
    await makeProfile(alice);
    expect((await alice.patch('/api/users/me').send({})).status).toBe(400);
  });

  test('a profile is needed before using data routes', async () => {
    const res = await alice.get('/api/journals');
    expect(res.body.error.code).toBe('PROFILE_NOT_FOUND');
  });

  test('18+ and consent are enforced; reading still works', async () => {
    await makeProfile(alice, { analysisConsent: false });
    expect((await alice.post('/api/journals').send(entry)).body.error.code).toBe('CONSENT_REQUIRED');
    await alice.patch('/api/users/me').send({ isAdultConfirmed: false, analysisConsent: true });
    expect((await alice.post('/api/journals').send(entry)).body.error.code).toBe('ADULT_CONFIRMATION_REQUIRED');
    expect((await alice.post('/api/quizzes').send({ answers: [1, 1, 1, 1, 1] })).status).toBe(403);
    expect((await alice.get('/api/journals')).status).toBe(200);
  });
});

describe('request handling', () => {
  beforeEach(() => makeProfile(alice));

  test('bad JSON, wrong content type, huge body and bad encodings get clean 4xx errors', async () => {
    const post = () => alice.post('/api/journals');
    expect((await post().set('Content-Type', 'application/json').send('{bad')).body.error.code).toBe('INVALID_JSON');
    expect((await post().type('form').send('dayText=hi')).status).toBe(415);
    expect((await post().set('Content-Type', 'text/plain').send('hi')).status).toBe(415);
    expect((await post().send({ dayText: 'a'.repeat(200000) })).status).toBe(413);
    expect((await post().set('Content-Type', 'application/json').set('Content-Encoding', 'bogus').send('{}')).status).toBe(415);
    expect((await post().set('Content-Type', 'application/json; charset=nope').send('{}')).status).toBe(415);
    expect((await alice.get('/api/journals/%E0%A4%A')).status).toBe(400);
  });

  test.each([
    {}, { dayText: '' }, { dayText: '   ' }, { dayText: 5 }, { dayText: { $gt: '' } }, { dayText: ['a'] },
    { dayText: 'a'.repeat(5001) }, { dayText: 'a\u0000b' }, { dayText: 'ok', userId: ID },
    { dayText: 'ok', analysisStatus: 'complete' }, { dayText: 'ok', localDate: '2026-02-30' },
    { dayText: 'ok', localDate: '1900-01-01' }, { dayText: 'ok', localDate: '2999-01-01' }, [entry],
  ])('invalid journal %# is rejected and not saved', async (body) => {
    expect((await alice.post('/api/journals').send(body)).status).toBe(400);
    expect(await Journal.countDocuments()).toBe(0);
  });

  test('__proto__ keys do not change anything', async () => {
    await alice.post('/api/journals').set('Content-Type', 'application/json')
      .send('{"dayText":"ok","__proto__":{"isAdmin":true}}');
    expect({}.isAdmin).toBeUndefined();
  });

  test.each([
    '/api/journals?userId=x', '/api/journals?date[$ne]=x', '/api/journals?date=2026-01-01&date=2026-01-02',
    '/api/journals?limit=1000', '/api/journals?page=-1', '/api/journals?from=2026-02-01&to=2026-01-01',
    '/api/journals?date=2026-01-01&from=2026-01-01', '/api/journals/not-an-id', `/api/journals/${ID}?x=1`,
    '/api/users/me?uid=bob', '/api/quizzes?userId=x', '/api/calendar?month=2026-13', '/api/calendar',
    '/api/insights?from=2026-01-01', '/api/insights?from=2000-01-01&to=2026-01-01',
  ])('invalid query %s gets 400', async (url) => {
    expect((await alice.get(url)).status).toBe(400);
  });

  test('bodies are rejected where none is expected', async () => {
    expect((await alice.get('/api/users/me').send({ a: 1 })).status).toBe(400);
    expect((await alice.del('/api/users/me').send({ uid: 'bob' })).status).toBe(400);
    expect(await User.countDocuments()).toBe(1);
  });

  test('unknown routes give JSON 404, with security headers', async () => {
    const res = await alice.get('/api/nothing');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('CORS allows only listed origins', async () => {
    const ok = await request(app).get('/api/health').set('Origin', env.corsOrigins[0]);
    expect(ok.headers['access-control-allow-origin']).toBe(env.corsOrigins[0]);
    const bad = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });

  test('unexpected errors reveal nothing and do not log journal text', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(Journal, 'countDocuments').mockRejectedValue(new Error('SECRET journal text'));
    const res = await alice.get('/api/journals');
    expect(res.status).toBe(500);
    expect(JSON.stringify([res.body, log.mock.calls])).not.toContain('SECRET');
  });
});

describe('journals and ownership', () => {
  let id;
  beforeEach(async () => {
    await makeProfile(alice);
    await makeProfile(bob);
    id = (await alice.post('/api/journals').send(entry)).body.journal.id;
  });

  test('several journals per day are allowed and can be filtered by date', async () => {
    const second = await alice.post('/api/journals').send(entry);
    expect(second.status).toBe(201);
    const date = second.body.journal.localDate;
    expect((await alice.get(`/api/journals?date=${date}`)).body.total).toBe(2);
    expect((await alice.get('/api/journals?date=2020-01-01')).body.total).toBe(0);
  });

  test('safety check runs and analysis failure keeps the journal saved', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await alice.post('/api/journals').send(entry);
    expect(res.status).toBe(201);
    expect(res.body.safety).toEqual({ status: 'no_match' });
    expect(['complete', 'failed']).toContain(res.body.journal.analysisStatus);
    expect(res.body.help.numbers).toContain('14416');
  });

  test('another user cannot see, change, retry or delete a journal', async () => {
    expect((await bob.get(`/api/journals/${id}`)).status).toBe(404);
    expect((await bob.put(`/api/journals/${id}`).send(entry)).status).toBe(404);
    expect((await bob.post(`/api/journals/${id}/analyze`)).status).toBe(404);
    expect((await bob.del(`/api/journals/${id}`)).status).toBe(404);
    expect((await bob.get('/api/journals')).body.total).toBe(0);
    expect((await alice.get(`/api/journals/${id}`)).body.journal.dayText).toBe(entry.dayText);
  });

  test('owner can edit and delete; linked analysis is removed', async () => {
    const user = await User.findOne({ authUid: 'alice' });
    await Analysis.create({ journalId: id, userId: user._id, modelVersion: 't' });
    const res = await alice.put(`/api/journals/${id}`).send({ dayText: 'Changed.' });
    expect(res.body.journal.dayText).toBe('Changed.');
    expect(await Analysis.countDocuments()).toBe(0);
    expect((await alice.del(`/api/journals/${id}`)).status).toBe(204);
    expect((await alice.get(`/api/journals/${id}`)).status).toBe(404);
  });

  test('analysis failure keeps the journal and keeps a triggered safety result', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(safety, 'checkCrisisLanguage').mockReturnValue({ status: 'triggered' });
    jest.spyOn(pipeline, 'analyseJournal').mockRejectedValue(new Error('ML down'));
    const res = await alice.post('/api/journals').send(entry);
    expect(res.status).toBe(201);
    expect(res.body.safety.status).toBe('triggered');
    expect(res.body.journal.analysisStatus).toBe('failed');
  });

  test('a broken or odd safety service reports not_checked', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const spy = jest.spyOn(safety, 'checkCrisisLanguage').mockImplementation(() => { throw new Error('boom'); });
    expect((await alice.post('/api/journals').send(entry)).body.safety.status).toBe('not_checked');
    spy.mockReturnValue({ status: 'safe' });
    expect((await alice.post('/api/journals').send(entry)).body.safety.status).toBe('not_checked');
  });

  test('deleting during analysis leaves no orphan result', async () => {
    jest.spyOn(pipeline, 'analyseJournal').mockImplementation(async (j) => {
      await Journal.deleteOne({ _id: j._id });
      await Analysis.create({ journalId: j._id, userId: j.userId, modelVersion: 't' });
    });
    expect((await alice.post('/api/journals').send(entry)).status).toBe(409);
    expect(await Analysis.countDocuments()).toBe(0);
  });

  test('editing during analysis discards the stale result', async () => {
    jest.spyOn(pipeline, 'analyseJournal').mockImplementation(async (j) => {
      await Journal.updateOne({ _id: j._id }, { $inc: { revision: 1 } });
      await Analysis.create({ journalId: j._id, userId: j.userId, modelVersion: 't' });
    });
    expect((await alice.post(`/api/journals/${id}/analyze`)).status).toBe(409);
    expect(await Analysis.countDocuments()).toBe(0);
    expect((await Journal.findById(id)).analysisStatus).toBe('pending');
  });
});

describe('other routes', () => {
  beforeEach(() => makeProfile(alice));

  test('quizzes, insights and calendar services respond and save quiz results', async () => {
    const quizRes = await alice.post('/api/quizzes').send({ answers: [3, 2, 3, 2, 3] });
    expect(quizRes.status).toBe(201);
    expect(quizRes.body.result.rawScore).toBe(13);
    expect(quizRes.body.result.percentageScore).toBe(52);
    expect((await alice.get('/api/insights?from=2026-01-01&to=2026-01-31')).status).toBe(200);
    expect((await alice.get('/api/calendar?month=2026-01')).status).toBe(200);
    expect(await QuizResult.countDocuments()).toBe(1);
  });

  test.each([[[1, 2, 3, 4]], [[1, 2, 3, 4, 6]], [[1, 2, 3, 4, -1]], [[1, 2, 3, 4, 1.5]], [['1', 2, 3, 4, 5]]])(
    'invalid quiz answers %p are rejected', async (answers) => {
      expect((await alice.post('/api/quizzes').send({ answers })).status).toBe(400);
    });

  test('quiz wiring works once scoring exists; scores cannot be sent by the client', async () => {
    jest.spyOn(scoring, 'scoreWho5').mockReturnValue({ rawScore: 13, percentageScore: 52 });
    expect((await alice.post('/api/quizzes').send({ answers: [3, 2, 3, 2, 3], percentageScore: 100 })).status).toBe(400);
    expect((await alice.post('/api/quizzes').send({ answers: [3, 2, 3, 2, 3] })).status).toBe(201);
    await makeProfile(bob);
    expect((await bob.get('/api/quizzes')).body.total).toBe(0);
    expect((await alice.get('/api/quizzes')).body.total).toBe(1);
  });
});

describe('account deletion', () => {
  async function seed(who, uid) {
    await makeProfile(who);
    const id = (await who.post('/api/journals').send(entry)).body.journal.id;
    const userId = (await User.findOne({ authUid: uid }))._id;
    await Analysis.create({ journalId: id, userId, modelVersion: 't' });
    await DailyMetric.create({ userId, localDate: '2026-01-01', formulaVersion: 't' });
    await Suggestion.create({ userId, localDate: '2026-01-01', ruleId: 'r', message: 'm', reason: 'r' });
    await QuizResult.create({ userId, answers: [1, 1, 1, 1, 1], rawScore: 5, percentageScore: 20, questionnaireVersion: 't' });
  }
  const counts = () =>
    Promise.all([User, Journal, Analysis, DailyMetric, Suggestion, QuizResult].map((m) => m.countDocuments()));

  test('needs a recent sign-in', async () => {
    await seed(alice, 'alice');
    const before = await counts();
    expect((await as('stale').del('/api/users/me')).body.error.code).toBe('RECENT_LOGIN_REQUIRED');
    expect(await counts()).toEqual(before);
  });

  test('removes all of this user’s records and login, and nobody else’s', async () => {
    await seed(alice, 'alice');
    await seed(bob, 'bob');
    const bobUser = await User.findOne({ authUid: 'bob' });
    const bobCounts = await Promise.all(
      [User, Journal, Analysis, DailyMetric, Suggestion, QuizResult].map((m) =>
        m.countDocuments(m === User ? { _id: bobUser._id } : { userId: bobUser._id })
      )
    );
    expect((await alice.del('/api/users/me')).status).toBe(204);
    expect(await counts()).toEqual(bobCounts);
    expect((await bob.get('/api/journals')).body.total).toBe(1);
    expect(deleted).toEqual(['alice']);
  });

  test('can be retried if Firebase deletion fails', async () => {
    let calls = 0;
    const flaky = build({ deleteAuthUser: async () => { if (!calls++) throw new Error('down'); } });
    await makeProfile(alice);
    const del = () => request(flaky).delete('/api/users/me').set('Authorization', 'Bearer alice');
    expect((await del()).status).toBe(502);
    expect((await del()).status).toBe(204);
  });

  test('an account being deleted is locked', async () => {
    await makeProfile(alice);
    await User.updateOne({ authUid: 'alice' }, { deletionRequestedAt: new Date() });
    expect((await alice.post('/api/journals').send(entry)).status).toBe(409);
    expect((await alice.del('/api/users/me')).status).toBe(204);
  });
});

describe('limits and production settings', () => {
  const call = (a, token) => request(a).post('/api/users/me').set('Authorization', `Bearer ${token}`).send({});

  test('IP limit also covers bad tokens', async () => {
    const limited = build({ rateLimitMax: 2 });
    await call(limited, 'bad');
    await call(limited, 'bad');
    expect((await call(limited, 'bad')).status).toBe(429);
  });

  test('write limit is counted per account', async () => {
    const limited = build({ writeLimitMax: 2 });
    await call(limited, 'alice');
    await call(limited, 'alice');
    expect((await call(limited, 'alice')).status).toBe(429);
    expect((await call(limited, 'bob')).status).toBe(400);
  });

  test('unsafe production settings stop the server', () => {
    const base = { nodeEnv: 'production', requireEmailVerification: true, corsOrigins: ['https://a.example'] };
    const raw = { CORS_ORIGINS: 'https://a.example' };
    expect(() => env.checkProductionSettings(base, raw)).not.toThrow();
    expect(() => env.checkProductionSettings({ ...base, requireEmailVerification: false }, raw)).toThrow();
    expect(() => env.checkProductionSettings({ ...base, corsOrigins: ['http://a.example'] }, raw)).toThrow();
    expect(() => env.checkProductionSettings(base, { ...raw, FIREBASE_AUTH_EMULATOR_HOST: 'x' })).toThrow();
  });
});
