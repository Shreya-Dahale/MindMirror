/**
 * OWNER: Shreya D.
 * Calls the private Python ML service: POST {ML_SERVICE_URL}/analyze.
 * Sends only the three journal answers and X-Service-Key header. Never logs journal text.
 */

const DEFAULT_TIMEOUT_MS = 15000;

async function analyse({ dayText, upsetText, excitingText }, options = {}) {
  const baseUrl = (options.baseUrl || process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
  const serviceKey = options.serviceKey ?? process.env.ML_SERVICE_KEY;
  const timeoutMs = options.timeoutMs ?? (Number(process.env.ML_SERVICE_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS);

  if (!serviceKey) {
    throw new Error('ML_SERVICE_KEY is not configured');
  }

  const response = await fetch(`${baseUrl}/analyze`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Service-Key': serviceKey,
    },
    body: JSON.stringify({
      dayText: dayText || '',
      upsetText: upsetText || '',
      excitingText: excitingText || '',
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`ML service returned status ${response.status}`);
  }

  const payload = await response.json();
  if (
    !payload ||
    typeof payload.modelVersion !== 'string' ||
    !payload.thresholds ||
    typeof payload.thresholds !== 'object' ||
    !Array.isArray(payload.sentences)
  ) {
    throw new Error('ML service returned an invalid response shape');
  }

  return payload;
}

module.exports = { analyse };
