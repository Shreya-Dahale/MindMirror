const { ApiError } = require('../utils/errors');
const { empty } = require('./schemas');

// validate({ body, query, params }) checks input with zod schemas.
// Clean values are placed in req.valid (req.query is read-only in Express 5).
function validate(schemas) {
  return function validator(req, res, next) {
    req.valid = {};
    // Anything not declared by the route must be empty.
    for (const [part, schema] of Object.entries({ query: empty, body: empty, ...schemas })) {
      const result = schema.safeParse(req[part] ?? {});
      if (!result.success) {
        const details = result.error.issues.map((i) => ({
          field: [part, ...i.path].join('.'),
          message: i.message,
        }));
        throw new ApiError(400, 'VALIDATION_ERROR', 'Check the highlighted fields.', details);
      }
      req.valid[part] = result.data;
    }
    next();
  };
}

module.exports = { validate };
