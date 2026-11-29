const { Router } = require('express');
const c = require('../controllers/insights');
const { requireProfile } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const s = require('../middleware/schemas');

const router = Router();
router.get('/', requireProfile, validate({ query: s.insights }), c.getInsights);

module.exports = router;
