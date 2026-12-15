// The YMove match check as the real command (functions/scripts/ymoveMatch.js), run as a separate program with fetch replaced by a small fake of YMove's search, so
// nothing leaves the test. It reads the app's real data files for the names.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';

const FUNCTIONS = path.join(__dirname, '..', 'functions');
const SCRIPT = path.join('scripts', 'ymoveMatch.js');
const KEY = 'ym_test_key_0123456789';

let dir;
let preload;
let log;
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ymove-match-'));
  log = path.join(dir, 'requests.log');
  preload = path.join(dir, 'fake-fetch.mjs');
  fs.writeFileSync(preload, `
import { appendFileSync } from 'node:fs';
globalThis.fetch = async (url, options) => {
  appendFileSync(${JSON.stringify(log)}, JSON.stringify({ url: String(url), key: options.headers['X-API-Key'] }) + '\\n');
  if (process.env.FAKE_STATUS) return { ok: false, status: Number(process.env.FAKE_STATUS), json: async () => ({}) };
  const q = (new URL(url).searchParams.get('search') || '').toLowerCase();
  const data = q.includes('push-up') ? [{ id: 'p1', title: 'Push-up', equipment: 'bodyweight' }] : [{ id: 'x', title: 'Something Else', equipment: 'cable' }];
  return { ok: true, status: 200, json: async () => ({ data }) };
};
`);
});
afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); });
beforeEach(() => { fs.rmSync(log, { force: true }); });

const run = (args = [], env = {}) => {
  const r = spawnSync(process.execPath, ['--import', preload, SCRIPT, ...args], { cwd: FUNCTIONS, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: dir, ...env }, timeout: 60000 });
  return { status: r.status, out: r.stdout || '', err: r.stderr || '' };
};
const requests = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

describe('the YMove match check', () => {
  it('stops with a way to fix it when the key is not in the terminal, and asks YMove nothing', () => {
    const r = run(['--limit=3']);
    expect(r.status).toBe(2);
    expect(r.err).toContain('YMOVE_API_KEY is not set in this terminal');
    expect(requests()).toEqual([]);
  });

  it('refuses an option it does not know, and one without a value', () => {
    expect(run(['--bogus'], { YMOVE_API_KEY: KEY }).status).toBe(2);
    expect(run(['--limit=abc'], { YMOVE_API_KEY: KEY }).status).toBe(2);
    expect(run(['--names'], { YMOVE_API_KEY: KEY }).status).toBe(2);
    expect(requests()).toEqual([]);
  });

  it('asks only about the names it is given with --names, one search each, without videos, with the key in the header', () => {
    const r = run(['--names=Push-Up,Barbell Bench Press'], { YMOVE_API_KEY: KEY });
    expect(r.status).toBe(0);
    expect(r.out).toContain('Asking YMove\'s search about 2 exercise names...');
    expect(r.out).toContain('Matched 1 of 2 exercise names asked about (1 with the same name, 0 by the looser rule).');
    expect(r.out).toContain('  Barbell Bench Press  ->  Something Else');
    const asked = requests();
    expect(asked).toHaveLength(2);
    expect(asked.every((q) => q.key === KEY && q.url.includes('includeVideos=false') && q.url.includes('/exercises?search='))).toBe(true);
    expect(asked.some((q) => /\/exercises\/[^?]/.test(q.url))).toBe(false);
  });

  it('never prints the key', () => {
    const r = run(['--names=Push-Up'], { YMOVE_API_KEY: KEY });
    expect(r.out + r.err).not.toContain(KEY);
  });

  it('takes the names from the app\'s own exercise library, programs and community workouts, and --limit asks about only the first few', () => {
    const r = run(['--limit=4'], { YMOVE_API_KEY: KEY });
    expect(r.status).toBe(0);
    expect(r.out).toContain('Asking YMove\'s search about 4 exercise names...');
    const names = requests().map((q) => decodeURIComponent(new URL(q.url).searchParams.get('search')));
    expect(names.sort()).toEqual(['Barbell Bench Press', 'Dumbbell Bench Press', 'Incline Barbell Bench Press', 'Incline Dumbbell Press']);
  });

  it('says the names were not asked, and stops asking, when YMove refuses every request (a wrong key)', () => {
    const r = run(['--limit=40'], { YMOVE_API_KEY: KEY, FAKE_STATUS: '401' });
    expect(r.status).toBe(0);
    expect(r.out).toContain('NOT ASKED: 40 names');
    expect(r.out).toContain('Matched 0 of 0');
    expect(requests().length).toBeLessThanOrEqual(5 + 2);
  });
});
