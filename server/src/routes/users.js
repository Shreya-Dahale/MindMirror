const { Router } = require('express');
const c = require('../controllers/users');
const { requireProfile } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const s = require('../middleware/schemas');

module.exports = ({ deleteAuthUser }) => {
  const router = Router();
  router.post('/me', validate({ body: s.createProfile }), c.createMe);
  router.get('/me', validate({}), requireProfile, c.getMe);
  router.patch('/me', requireProfile, validate({ body: s.updateProfile }), c.updateMe);
  router.delete('/me', validate({}), c.deleteMe(deleteAuthUser));
  return router;
};
