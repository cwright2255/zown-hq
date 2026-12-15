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
  appendFileSync(${JSON.stringify(log)}, JSON.stringify({ url: String(url), key: options.headers['X-API-Key'] }) + '\\n');
  const ok = (body) => ({ ok: true, status: 200, json: async () => body });
  if (process.env.FAKE_STATUS) return { ok: false, status: Number(process.env.FAKE_STATUS), json: async () => ({}) };
  const u = new URL(url);
  const p = u.pathname;
  if (p.endsWith('/usage')) return ok({ data: { plan: 'pro', monthlyExercisesUsed: 3, monthlyExerciseLimit: 350, apiKey: process.env.YMOVE_API_KEY } });
  if (p.endsWith('/foods')) return ok({ data: [{ id: 'f1', displayName: u.searchParams.get('query') + ' (cooked)', servingSize: 100, servingDescription: '100g', calories: 165, protein: 31, fat: 3.6, carbs: 0, sodium: 74, source: 'usda' }], pagination: { total: 57 } });
  if (p.includes('/foods/barcode/')) return p.endsWith('/0000') ? { ok: false, status: 404, json: async () => ({}) } : ok({ data: { id: 'b1', name: 'Hazelnut spread', servingSize: 15, calories: 80, source: 'openfoodfacts' } });
  if (p.endsWith('/recipes/search')) return ok({ data: [{ id: 'r1', title: 'Chicken Bowl', calories: 450, protein: 40, carbs: 30, fat: 12, prepTimeMin: 10, cookTimeMin: 20 }], pagination: { total: 120 } });
  if (p.includes('/recipes/r1')) return ok({ data: { title: 'Chicken Bowl', servings: 2, ingredients: [{ name: 'chicken', gramsEquivalent: 200 }], instructions: ['a', 'b'] } });
  return { ok: false, status: 500, json: async () => ({}) };
};
`);
});
afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); });
beforeEach(() => { fs.rmSync(log, { force: true }); });

const run = (args = [], env = {}) => {
  const r = spawnSync(process.execPath, ['--import', preload, SCRIPT, ...args], { cwd: FUNCTIONS, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: dir, ...env }, timeout: 90000 });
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

  it.each([['--bogus'], ['--limit=abc'], ['--only=exercises'], ['--foods'], ['--country=USA']])('refuses the option %s and asks YMove nothing', (arg) => {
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
    const urls = requests().map((q) => decodeURIComponent(q.url));
    expect(urls).toHaveLength(2);
    expect(urls.some((u) => u.includes('query=oatmeal') && u.includes('country=US') && u.includes('pageSize=10'))).toBe(true);
    expect(urls.some((u) => u.includes('query=tuna salad'))).toBe(true);
  });

  it('asks about the forty everyday foods, the four barcodes and the seven recipe searches when it is given nothing', () => {
    const r = run([], { YMOVE_API_KEY: KEY });
    expect(r.status).toBe(0);
    expect(r.out).toContain("Asking YMove's food search about 40 foods...");
    expect(r.out).toContain('Looking up 4 barcodes...');
    expect(r.out).toContain("Searching YMove's recipes 7 ways...");
    expect(requests()).toHaveLength(1 + 40 + 4 + 7 + 1);
  });

  it('says nothing was answered, and stops asking, when YMove refuses every request (a wrong key)', () => {
    const r = run(['--only=foods', '--limit=40'], { YMOVE_API_KEY: KEY, FAKE_STATUS: '401' });
    expect(r.status).toBe(0);
    expect(r.out).toContain('FOODS: 0 of 40 searches answered.');
    expect(r.out).toContain('YMove did not answer');
    expect(requests().length).toBeLessThanOrEqual(5 + 2);
  });
});
