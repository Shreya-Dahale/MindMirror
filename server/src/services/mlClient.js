/**
 * OWNER: Shreya D.  STATUS: placeholder.
 * Calls the private Python service: POST {ML_SERVICE_URL}/analyze
 *  - Send the shared secret ML_SERVICE_KEY in a header (for example X-Service-Key).
 *  - Send only the journal answers. No name, email or user id.
 *  - Use a timeout, for example AbortSignal.timeout(15000).
 *  - Throw on a timeout or non-2xx response. Never log journal text.
 * Request and response shape: docs/api-contract.md
 */
const { NotImplementedError } = require('../utils/errors');

async function analyse({ dayText, upsetText, excitingText }) {
  throw new NotImplementedError('ML service client');
}

module.exports = { analyse };
