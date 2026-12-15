// functions/scripts/ymovePatientFetch.js
//
// `fetch` for the YMove food check: one request at a time, a short pause between them, and when YMove answers 429 ("too many requests") it waits as long as
// YMove's Retry-After header says (YMove's docs: "wait and try again, after the Retry-After header when there is one") and asks again. It also keeps what YMove
// said about its limit, since YMove's pages do not give one: how often it refused, what it asked for, and the headers and words of the first refusal.
//
// This is for the check only. The app's own requests (ymoveNutrition.js) do not wait: a person is waiting for those, and what they do on a 429 is decided
// when the food search is moved to YMove.

const LIMIT_HEADER = /rate|retry|limit|remaining|reset/i;

/** Seconds from a Retry-After value (a number of seconds, or a date), or null when there is none or it makes no sense. */
export function parseRetryAfter(value, now = Date.now()) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (text === '') return null;
  if (/^\d+(\.\d+)?$/.test(text)) return Number(text);
  const at = Date.parse(text);
  if (Number.isNaN(at)) return null;
  return Math.max(0, Math.ceil((at - now) / 1000));
}

/** The headers of an answer that are about limits, as { name: value }, lower case. */
export function limitHeaders(res) {
  const out = {};
  const headers = res?.headers;
  if (headers && typeof headers.forEach === 'function') {
    headers.forEach((value, name) => {
      if (LIMIT_HEADER.test(name)) out[String(name).toLowerCase()] = String(value);
    });
  }
  return out;
}

/**
 * @param {object} [o]
 * @param {typeof fetch} [o.fetchFn]
 * @param {(ms: number) => Promise<void>} [o.sleep]
 * @param {number} [o.paceMs] pause before every request but the first
 * @param {number} [o.maxRetries] how many times a request refused with 429 is asked again
 * @param {number} [o.maxWaitSec] the longest wait the check will sit through; a Retry-After longer than this is not waited for
 * @param {number} [o.firstWaitSec] the wait when YMove does not say (doubles each time)
 */
export function makePatientFetch({
  fetchFn = (...args) => fetch(...args), sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); }),
  paceMs = 300, maxRetries = 4, maxWaitSec = 60, firstWaitSec = 2,
} = {}) {
  const stats = { requests: 0, limited: 0, waitedSec: 0, paceMs, maxWaitSec, askedFor: [], headers: null, body: null, tooLong: false };

  const patientFetch = async (url, options) => {
    if (stats.requests > 0 && paceMs > 0) await sleep(paceMs);
    for (let attempt = 0; ; attempt += 1) {
      stats.requests += 1;
      const res = await fetchFn(url, options);
      if (res.status !== 429) return res;
      stats.limited += 1;
      const asked = parseRetryAfter(res.headers?.get?.('retry-after'));
      stats.askedFor.push(asked);
      if (stats.headers === null) {
        stats.headers = limitHeaders(res);
        stats.body = typeof res.text === 'function' ? String(await res.text().catch(() => '')).slice(0, 300) : '';
      }
      if (attempt >= maxRetries) return res;
      const waitSec = asked === null ? firstWaitSec * 2 ** attempt : asked;
      if (waitSec > maxWaitSec) {
        stats.tooLong = true;
        return res;
      }
      stats.waitedSec += waitSec;
      await sleep(waitSec * 1000);
    }
  };
  return { fetch: patientFetch, stats };
}
