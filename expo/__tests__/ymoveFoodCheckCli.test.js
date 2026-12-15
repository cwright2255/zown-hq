// The YMove food check as the real command (functions/scripts/ymoveFoodCheck.js), run as a separate program with fetch replaced by a small fake of YMove's
// foods, barcodes, recipes and usage, so nothing leaves the test.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';

const FUNCTIONS = path.join(__dirname, '..', 'functions');
const SCRIPT = path.join('scripts', 'ymoveFoodCheck.js');
const KEY = 'ym_test_key_0123456789';

let dir;
let preload;
let log;
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ymove-food-'));
  log = path.join(dir, 'requests.log');
  preload = path.join(dir, 'fake-fetch.mjs');
  fs.writeFileSync(preload, `
import { appendFileSync } from 'node:fs';
globalThis.fetch = async (url, options) => {
  globalThis.inflight = (globalThis.inflight || 0) + 1;
  appendFileSync(${JSON.stringify(log)}, JSON.stringify({ url: String(url), key: options.headers['X-API-Key'], inflight: globalThis.inflight }) + '\\n');
  await new Promise((resolve) => setTimeout(resolve, 3));
  globalThis.inflight -= 1;
  const ok = (body) => ({ ok: true, status: 200, json: async () => body });
  if (process.env.FAKE_STATUS) return { ok: false, status: Number(process.env.FAKE_STATUS), json: async () => ({}) };
  globalThis.refused = globalThis.refused || 0;
  if (process.env.FAKE_LIMIT_FIRST && globalThis.refused < Number(process.env.FAKE_LIMIT_FIRST)) {
    globalThis.refused += 1;
    return { ok: false, status: 429, headers: new Headers({ 'Retry-After': '0', 'X-RateLimit-Limit': '10', 'Content-Type': 'application/json' }), text: async () => 'slow down ' + process.env.YMOVE_API_KEY, json: async () => ({}) };
  }
  if (process.env.FAKE_LIMIT_LONG) return { ok: false, status: 429, headers: new Headers({ 'Retry-After': '3600' }), text: async () => '', json: async () => ({}) };
  const u = new URL(url);
  const p = u.pathname;
  if (p.endsWith('/usage')) return ok({ data: { plan: 'pro', monthlyExercisesUsed: 3, monthlyExerciseLimit: 350, apiKey: process.env.YMOVE_API_KEY } });
  if (p.endsWith('/foods')) {
    const q = u.searchParams.get('query');
    const regular = { id: 'f1', displayName: q + ' (cooked)', servingSize: 100, servingDescription: '100g', calories: 165, protein: 31, fat: 3.6, carbs: 0, sodium: 74, source: 'usda' };
    const staple = { id: 'staple:s1', displayName: 'Staple ' + q, servingSize: 100, calories: 50, source: 'staple' };
    if (q === 'nothing') return ok({ data: [], pagination: { total: 0 } });
    if (q === 'stapleonly') return ok({ data: [staple], pagination: { total: 1 } });
    if (q === 'staplefirst') return ok({ data: [staple, regular], pagination: { total: 2 } });
    return ok({ data: [regular], pagination: { total: 57 } });
  }
  if (p.split('/').slice(-2)[0] === 'foods') return process.env.FAKE_ID_GONE ? { ok: false, status: 404, json: async () => ({}) } : ok({ data: { id: 'f1', displayName: 'opened by id', servingSize: 100, servingDescription: '100g', calories: process.env.FAKE_ID_CALORIES ? Number(process.env.FAKE_ID_CALORIES) : 165, protein: 31, fat: 3.6, carbs: 0, source: 'usda' } });
  if (p.includes('/foods/barcode/')) return p.endsWith('/0000') ? { ok: false, status: 404, json: async () => ({}) } : ok({ data: { id: 'b1', name: 'Hazelnut spread', servingSize: 15, calories: 80, source: 'openfoodfacts' } });
  if (p.endsWith('/recipes/search')) return ok({ data: [{ id: 'r1', title: 'Chicken Bowl', calories: 450, protein: 40, carbs: 30, fat: 12, prepTimeMin: 10, cookTimeMin: 20 }], pagination: { total: 120 } });
  if (p.includes('/recipes/r1')) return ok({ data: { title: 'Chicken Bowl', servings: 2, ingredients: [{ name: 'chicken', gramsEquivalent: 200 }], instructions: ['a', 'b'] } });
  return { ok: false, status: 500, json: async () => ({}) };
};
`);
});
afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); });
beforeEach(() => { fs.rmSync(log, { force: true }); });

const run = (args = [], env = {}, { defaultPace = false } = {}) => {
  const pace = defaultPace || args.some((a) => a.startsWith('--pace')) ? [] : ['--pace=0'];
  const r = spawnSync(process.execPath, ['--import', preload, SCRIPT, ...pace, ...args], { cwd: FUNCTIONS, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: dir, ...env }, timeout: 90000 });
  return { status: r.status, out: r.stdout || '', err: r.stderr || '' };
};
const requests = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

describe('the YMove food check', () => {
  it('stops with a way to fix it when the key is not in the terminal, and asks YMove nothing', () => {
    const r = run(['--limit=3']);
    expect(r.status).toBe(2);
    expect(r.err).toContain('YMOVE_API_KEY is not set in this terminal');
    expect(requests()).toEqual([]);
  });

  it.each([['--bogus'], ['--limit=abc'], ['--only=exercises'], ['--foods'], ['--country=USA'], ['--source=staple'], ['--source'], ['--pace=abc'], ['--pace=12345'], ['--pace=-5']])('refuses the option %s and asks YMove nothing', (arg) => {
    expect(run([arg], { YMOVE_API_KEY: KEY }).status).toBe(2);
    expect(requests()).toEqual([]);
  });

  it('runs all four sections by default, with the key in the header, and never asks for an exercise or a video', () => {
    const r = run(['--limit=2', '--barcodes=041631000564,0000', '--recipes=lasagna'], { YMOVE_API_KEY: KEY });
    expect(r.status).toBe(0);
    expect(r.out).toContain('USAGE (what YMove says about the account):');
    expect(r.out).toContain('"plan": "pro"');
    expect(r.out).toContain("Asking YMove's food search about 2 foods...");
    expect(r.out).toContain('FOODS: 2 of 2 searches answered.');
    expect(r.out).toContain('> chicken breast  (57 foods)');
    expect(r.out).toContain('BARCODES: 1 found of 2 asked.');
    expect(r.out).toContain('  0000: no such product');
    expect(r.out).toContain('RECIPES: 1 of 1 searches answered.');
    expect(r.out).toContain('One recipe whole ("Chicken Bowl"): 1 ingredients (1 with a weight in grams), 2 steps, 2 servings.');
    expect(r.out).toContain('RATE LIMIT: YMove did not refuse any of the 9 requests (about 0 ms apart).');
    const asked = requests();
    expect(asked.every((q) => q.key === KEY)).toBe(true);
    expect(asked.some((q) => /\/exercises/.test(q.url))).toBe(false);
    expect(asked.map((q) => new URL(q.url).pathname.replace('/api/v2', ''))).toEqual(expect.arrayContaining(['/usage', '/foods', '/foods/barcode/041631000564', '/recipes/search', '/recipes/r1']));
  });

  it('never prints the key, even when YMove sends it back in the usage', () => {
    const r = run(['--only=usage'], { YMOVE_API_KEY: KEY });
    expect(r.out).toContain('"apiKey": "(left out)"');
    expect(r.out + r.err).not.toContain(KEY);
  });

  it('runs only the section asked for with --only', () => {
    const r = run(['--only=barcodes', '--barcodes=041631000564'], { YMOVE_API_KEY: KEY });
    expect(r.out).toContain('BARCODES: 1 found of 1 asked.');
    expect(r.out).not.toContain('FOODS:');
    expect(r.out).not.toContain('USAGE');
    expect(r.out).not.toContain('RECIPES:');
    expect(requests()).toHaveLength(1);
  });

  it('asks about the foods it is given with --foods, one search each, favouring a country when --country is given', () => {
    const r = run(['--only=foods', '--foods=oatmeal,tuna salad', '--country=us'], { YMOVE_API_KEY: KEY });
    expect(r.out).toContain("Asking YMove's food search about 2 foods...");
    const urls = requests().map((q) => decodeURIComponent(q.url)).filter((u) => u.includes('/foods?'));
    expect(urls).toHaveLength(2);
    expect(urls.some((u) => u.includes('query=oatmeal') && u.includes('country=US') && u.includes('pageSize=10'))).toBe(true);
    expect(urls.some((u) => u.includes('query=tuna salad'))).toBe(true);
  });

  it('asks for the foods of one source with --source, and for all of them without it', () => {
    const searches = () => requests().map((q) => q.url).filter((u) => u.includes('/foods?'));
    run(['--only=foods', '--foods=oatmeal', '--source=usda'], { YMOVE_API_KEY: KEY });
    expect(searches()).toEqual([expect.stringContaining('&source=usda')]);
    fs.rmSync(log, { force: true });
    run(['--only=foods', '--foods=oatmeal'], { YMOVE_API_KEY: KEY });
    expect(searches()[0]).not.toContain('source=');
    fs.rmSync(log, { force: true });
    run(['--only=foods', '--foods=oatmeal', '--source=openfoodfacts'], { YMOVE_API_KEY: KEY });
    expect(searches()).toEqual([expect.stringContaining('&source=openfoodfacts')]);
  });

  it('shows what each food lacks and the tally by source', () => {
    const r = run(['--only=foods', '--foods=oatmeal'], { YMOVE_API_KEY: KEY });
    expect(r.out).toContain('By source, over the 1 foods shown below: usda 1 (sodium 1, saturated fat 0, all eight 0).');
    expect(r.out).toContain('(missing: fiber, sugar, saturatedFat)');
  });

  it('opens the first food of up to five searches again by its id, which is how the app opens a food, and says whether it is the same', () => {
    const r = run(['--only=foods', '--limit=8'], { YMOVE_API_KEY: KEY });
    expect(r.out).toContain('BY ID: 5 of 5 foods opened again by the id the search gave.');
    expect(r.out).toContain('  chicken breast: chicken breast (cooked) (id f1): same calories (165)');
    expect(r.out).toContain('(missing: fiber, sugar, saturatedFat)');
    const byId = requests().map((q) => new URL(q.url).pathname).filter((p) => p.endsWith('/foods/f1'));
    expect(byId).toHaveLength(5);
  });

  it('says when a food opened by its id has other figures than the search gave, and when it cannot be opened', () => {
    const different = run(['--only=foods', '--foods=oatmeal'], { YMOVE_API_KEY: KEY, FAKE_ID_CALORIES: '170' });
    expect(different.out).toContain('oatmeal: oatmeal (cooked) (id f1): calories differ: 165 in the search, 170 opened');
    const gone = run(['--only=foods', '--foods=oatmeal'], { YMOVE_API_KEY: KEY, FAKE_ID_GONE: '1' });
    expect(gone.out).toContain('BY ID: 0 of 1 foods opened again by the id the search gave.');
    expect(gone.out).toContain('oatmeal: oatmeal (cooked) (id f1): could not be opened');
  });

  it('opens the first food that is not one of YMove\'s own staples, and no food for a search that has none', () => {
    const r = run(['--only=foods', '--foods=nothing,stapleonly,staplefirst'], { YMOVE_API_KEY: KEY });
    expect(r.status).toBe(0);
    expect(r.out).toContain('BY ID: 1 of 1 foods opened again by the id the search gave.');
    const byId = requests().map((q) => new URL(q.url).pathname).filter((x) => /\/foods\/[^/]+$/.test(x) && !x.includes('/barcode/'));
    expect(byId).toHaveLength(1);
    expect(byId[0]).toMatch(/\/foods\/f1$/);
  });

  it('opens no food by its id when only the barcodes or the recipes are asked for', () => {
    run(['--only=barcodes', '--barcodes=041631000564'], { YMOVE_API_KEY: KEY });
    run(['--only=recipes', '--recipes=lasagna'], { YMOVE_API_KEY: KEY });
    expect(requests().map((q) => new URL(q.url).pathname).filter((p) => p.endsWith('/foods/f1'))).toEqual([]);
  });

  it('pauses between requests as long as --pace says', () => {
    const started = Date.now();
    const r = run(['--only=barcodes', '--barcodes=1,2,3', '--pace=250'], { YMOVE_API_KEY: KEY });
    const took = Date.now() - started;
    expect(r.out).toContain('BARCODES: 3 found of 3 asked.');
    expect(took).toBeGreaterThanOrEqual(500);
  });

  it('pauses 300 milliseconds between requests when --pace is left out', () => {
    const started = Date.now();
    const r = run(['--only=barcodes', '--barcodes=1,2,3,4,5,6'], { YMOVE_API_KEY: KEY }, { defaultPace: true });
    const took = Date.now() - started;
    expect(r.out).toContain('about 300 ms apart');
    expect(took).toBeGreaterThanOrEqual(1500);
  });

  it('asks one request at a time, never several at once, in the foods, the barcodes and the recipes', () => {
    run(['--limit=6', '--barcodes=1,2,3,4,5,6', '--recipes=a,b,c,d,e,f'], { YMOVE_API_KEY: KEY });
    expect(requests().length).toBeGreaterThan(18);
    expect(Math.max(...requests().map((q) => q.inflight))).toBe(1);
  });

  it('asks the foods in the order given', () => {
    const r = run(['--only=foods', '--limit=6'], { YMOVE_API_KEY: KEY });
    expect(r.out).toContain('FOODS: 6 of 6 searches answered.');
    expect(requests().filter((q) => q.url.includes('/foods?')).map((q) => decodeURIComponent(q.url).match(/query=([^&]*)/)[1])).toEqual(['chicken breast', 'brown rice', 'white rice cooked', 'banana', 'apple', 'egg']);
  });

  it('waits when YMove says too many requests, asks again, answers every search, and reports what YMove said about its limit', () => {
    const r = run(['--only=foods', '--limit=2'], { YMOVE_API_KEY: KEY, FAKE_LIMIT_FIRST: '2' });
    expect(r.status).toBe(0);
    expect(r.out).toContain('FOODS: 2 of 2 searches answered.');
    expect(r.out).toContain('RATE LIMIT: YMove said "too many requests" (429) 2 times in 6 requests, about 0 ms apart. The check waited 0 s in all.');
    expect(r.out).toContain('  Retry-After, each time: 0 s, 0 s.');
    expect(r.out).toContain('  Headers about limits on the first refusal: retry-after=0, x-ratelimit-limit=10.');
    expect(r.out).toContain('  Its words: slow down (left out)');
    expect(r.out + r.err).not.toContain(KEY);
    expect(requests()).toHaveLength(6);
  });

  it('gives up on a wait longer than it sits through, says so, and stops asking after five in a row', () => {
    const r = run(['--only=foods', '--limit=40'], { YMOVE_API_KEY: KEY, FAKE_LIMIT_LONG: '1' });
    expect(r.status).toBe(0);
    expect(r.out).toContain('FOODS: 0 of 40 searches answered.');
    expect(r.out).toContain('longer than the 60 s the check waits');
    expect(r.out).toContain('Retry-After, each time: 3600 s');
    expect(requests()).toHaveLength(5);
  });

  it('asks about the forty everyday foods, the four barcodes and the seven recipe searches when it is given nothing', () => {
    const r = run([], { YMOVE_API_KEY: KEY });
    expect(r.status).toBe(0);
    expect(r.out).toContain("Asking YMove's food search about 40 foods...");
    expect(r.out).toContain('Looking up 4 barcodes...');
    expect(r.out).toContain("Searching YMove's recipes 7 ways...");
    expect(requests()).toHaveLength(1 + 40 + 5 + 4 + 7 + 1);
  });

  it('says nothing was answered, and stops asking, when YMove refuses every request (a wrong key)', () => {
    const r = run(['--only=foods', '--limit=40'], { YMOVE_API_KEY: KEY, FAKE_STATUS: '401' });
    expect(r.status).toBe(0);
    expect(r.out).toContain('FOODS: 0 of 40 searches answered.');
    expect(r.out).toContain('YMove did not answer');
    expect(requests().length).toBeLessThanOrEqual(5 + 2);
  });
});
