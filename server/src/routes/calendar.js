const { Router } = require('express');
const c = require('../controllers/calendar');
const { requireProfile } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const s = require('../middleware/schemas');

const router = Router();
router.get('/', requireProfile, validate({ query: s.calendar }), c.getMonth);

module.exports = router;
