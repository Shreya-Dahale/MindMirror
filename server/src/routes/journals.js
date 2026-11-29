const { Router } = require('express');
const c = require('../controllers/journals');
const { requireProfile, requireAdult, requireConsent } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const s = require('../middleware/schemas');

const router = Router();
router.use(requireProfile);

// Writing and analysing need the 18+ confirmation and consent.
// Reading and deleting stay available even if consent is withdrawn.
const canAnalyse = [requireAdult, requireConsent];
const byId = validate({ params: s.idParam });

router.post('/', canAnalyse, validate({ body: s.createJournal }), c.create);
router.get('/', validate({ query: s.listJournals }), c.list);
router.get('/:id', byId, c.getOne);
router.put('/:id', canAnalyse, validate({ params: s.idParam, body: s.updateJournal }), c.update);
router.post('/:id/analyze', canAnalyse, byId, c.reanalyse);
router.delete('/:id', byId, c.remove);

module.exports = router;
