const { Router } = require('express');
const c = require('../controllers/quizzes');
const { requireProfile, requireAdult } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const s = require('../middleware/schemas');

const router = Router();
router.use(requireProfile);
// The quiz is optional and does not use journal analysis, so only 18+ is needed.
router.post('/', requireAdult, validate({ body: s.createQuiz }), c.create);
router.get('/', validate({ query: s.listQuizzes }), c.list);

module.exports = router;
