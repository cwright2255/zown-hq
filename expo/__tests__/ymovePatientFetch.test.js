// The `fetch` the YMove food check asks with (functions/scripts/ymovePatientFetch.js): one request after another with a pause, waiting as long as YMove's
// Retry-After says when it answers 429, and keeping what YMove said about its limit. Nothing here reaches YMove; time is a fake `sleep`.
import { parseRetryAfter, limitHeaders, makePatientFetch } from '../functions/scripts/ymovePatientFetch';

const answer = (status, headers = {}, text = '') => ({ ok: status < 400, status, headers: new Headers(headers), text: async () => text, json: async () => ({}) });

describe('Retry-After', () => {
  it('is read as seconds, as a date, or as nothing', () => {
    expect(parseRetryAfter('7')).toBe(7);
    expect(parseRetryAfter(' 2.5 ')).toBe(2.5);
    expect(parseRetryAfter('0')).toBe(0);
    expect(parseRetryAfter(new Date(1_000_000 + 30_000).toUTCString(), 1_000_000)).toBe(30);
    expect(parseRetryAfter(new Date(1_000_000 - 60_000).toUTCString(), 1_000_000)).toBe(0);
    expect(parseRetryAfter(new Date(1_000_000 + 30_000).toUTCString(), 1_000_500)).toBe(30);
    expect(parseRetryAfter('soon')).toBeNull();
    expect(parseRetryAfter('')).toBeNull();
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter(undefined)).toBeNull();
  });
});

describe('the headers about limits', () => {
  it('are the ones with rate, retry, limit, remaining or reset in the name, in lower case, and no others', () => {
    const res = answer(429, { 'Retry-After': '5', 'X-RateLimit-Limit': '10', 'X-RateLimit-Remaining': '0', 'Content-Type': 'application/json', 'Set-Cookie': 'a=b' });
    expect(limitHeaders(res)).toEqual({ 'retry-after': '5', 'x-ratelimit-limit': '10', 'x-ratelimit-remaining': '0' });
    expect(limitHeaders(answer(429, { 'X-Daily-Limit': '500', 'X-Quota-Remaining': '3', 'X-Window-Reset': '17', Server: 'nginx', Date: 'today' })))
      .toEqual({ 'x-daily-limit': '500', 'x-quota-remaining': '3', 'x-window-reset': '17' });
  });

  it('are none when the answer has no headers', () => {
    expect(limitHeaders({ status: 429 })).toEqual({});
    expect(limitHeaders(null)).toEqual({});
  });
});

describe('asking patiently', () => {
  const setup = (answers, options = {}) => {
    const sleeps = [];
    const calls = [];
    const fetchFn = jest.fn(async (url, o) => { calls.push({ url, o }); return answers.shift(); });
    const patient = makePatientFetch({ fetchFn, sleep: async (ms) => { sleeps.push(ms); }, ...options });
    return { patient, sleeps, calls, fetchFn };
  };

  it('gives the answer straight away when YMove does not refuse, passing the address and options on', async () => {
    const { patient, calls } = setup([answer(200)]);
    const res = await patient.fetch('https://x/y', { headers: { a: 'b' } });
    expect(res.status).toBe(200);
    expect(calls).toEqual([{ url: 'https://x/y', o: { headers: { a: 'b' } } }]);
    expect(patient.stats).toMatchObject({ requests: 1, limited: 0, waitedSec: 0 });
  });

  it('pauses before every request but the first, for as long as asked', async () => {
    const { patient, sleeps } = setup([answer(200), answer(200), answer(200)], { paceMs: 250 });
    await patient.fetch('a');
    expect(sleeps).toEqual([]);
    await patient.fetch('b');
    await patient.fetch('c');
    expect(sleeps).toEqual([250, 250]);
  });

  it('does not pause at all with a pause of 0', async () => {
    const { patient, sleeps } = setup([answer(200), answer(200)], { paceMs: 0 });
    await patient.fetch('a');
    await patient.fetch('b');
    expect(sleeps).toEqual([]);
  });

  it('waits what Retry-After says on a 429 and asks again, and gives the answer it then gets', async () => {
    const { patient, sleeps, fetchFn } = setup([answer(429, { 'Retry-After': '3' }), answer(429, { 'Retry-After': '5' }), answer(200)], { paceMs: 0 });
    const res = await patient.fetch('a');
    expect(res.status).toBe(200);
    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect(sleeps).toEqual([3000, 5000]);
    expect(patient.stats).toMatchObject({ requests: 3, limited: 2, waitedSec: 8, askedFor: [3, 5], tooLong: false });
  });

  it('waits 2, 4, 8 seconds when YMove does not say how long, and gives the 429 after the retries are used up', async () => {
    const { patient, sleeps, fetchFn } = setup(Array.from({ length: 10 }, () => answer(429)), { paceMs: 0, maxRetries: 3 });
    const res = await patient.fetch('a');
    expect(res.status).toBe(429);
    expect(fetchFn).toHaveBeenCalledTimes(4);
    expect(sleeps).toEqual([2000, 4000, 8000]);
    expect(patient.stats).toMatchObject({ limited: 4, waitedSec: 14, askedFor: [null, null, null, null] });
  });

  it('asks again up to four times by default, and sits through a minute by default', async () => {
    const { patient, fetchFn } = setup(Array.from({ length: 10 }, () => answer(429, { 'Retry-After': '0' })), { paceMs: 0 });
    expect((await patient.fetch('a')).status).toBe(429);
    expect(fetchFn).toHaveBeenCalledTimes(5);
    const sleeps = [];
    const slow = makePatientFetch({ fetchFn: async () => answer(429, { 'Retry-After': '61' }), sleep: async (ms) => { sleeps.push(ms); }, paceMs: 0 });
    expect((await slow.fetch('a')).status).toBe(429);
    expect(sleeps).toEqual([]);
    expect(slow.stats.tooLong).toBe(true);
  });

  it('does not wait for a Retry-After longer than it sits through, and says so', async () => {
    const { patient, sleeps, fetchFn } = setup([answer(429, { 'Retry-After': '3600' }), answer(200)], { paceMs: 0, maxWaitSec: 60 });
    const res = await patient.fetch('a');
    expect(res.status).toBe(429);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(sleeps).toEqual([]);
    expect(patient.stats).toMatchObject({ tooLong: true, askedFor: [3600], waitedSec: 0 });
  });

  it('waits for one just as long as the longest it sits through', async () => {
    const { patient, sleeps } = setup([answer(429, { 'Retry-After': '60' }), answer(200)], { paceMs: 0, maxWaitSec: 60 });
    expect((await patient.fetch('a')).status).toBe(200);
    expect(sleeps).toEqual([60000]);
  });

  it('keeps the headers and the words of the first refusal only', async () => {
    const { patient } = setup([answer(429, { 'Retry-After': '1', 'X-RateLimit-Limit': '10' }, 'Slow down'), answer(429, { 'Retry-After': '1', 'X-RateLimit-Limit': '99' }, 'Later words'), answer(200)], { paceMs: 0 });
    await patient.fetch('a');
    expect(patient.stats.headers).toEqual({ 'retry-after': '1', 'x-ratelimit-limit': '10' });
    expect(patient.stats.body).toBe('Slow down');
  });

  it('keeps only the first 300 characters of the words', async () => {
    const { patient } = setup([answer(429, { 'Retry-After': '0' }, 'x'.repeat(1000)), answer(200)], { paceMs: 0 });
    await patient.fetch('a');
    expect(patient.stats.body).toHaveLength(300);
  });

  it('does not retry any other failure: a wrong key is given back as it is', async () => {
    const { patient, fetchFn, sleeps } = setup([answer(401), answer(200)], { paceMs: 0 });
    expect((await patient.fetch('a')).status).toBe(401);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(sleeps).toEqual([]);
    expect(patient.stats.limited).toBe(0);
  });

  it('lets a request that cannot be made (no network) fail as it does', async () => {
    const patient = makePatientFetch({ fetchFn: async () => { throw new Error('offline'); }, sleep: async () => {}, paceMs: 0 });
    await expect(patient.fetch('a')).rejects.toThrow('offline');
  });
});
