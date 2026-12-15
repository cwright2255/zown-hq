// The command the Coach-actions check is run with (cd expo/functions && node safety/runActions.js), run for real under node against a fake `openai`
// package and a fake `firebase` program, in a copy of the folders it needs. This is what proves the glue works: that the app's own Coach code loads
// under plain node, the key is found without being printed, the options are read, and the exit code says whether the person
// would be shown something wrong.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { buildActionCases } from '../functions/safety/actionCases';

const EXPO = path.join(__dirname, '..');
const FUNCTIONS = path.join(EXPO, 'functions');
const REPLIES = require('./fixtures/coachActions/replies.json');
const KEY = 'sk-test-key-0123456789';

// The app's files the check loads (and the ones those import): copied so the tree is small.
const APP_FILES = [
  'lib/coachActions.js', 'lib/coachCatalog.js', 'lib/coachCalendar.js', 'lib/coachFeedback.js', 'lib/programSchedule.js', 'lib/dietProfile.js',
  'lib/trainingProgramProgress.js', 'lib/calendarEvents.js', 'lib/foodLog.js', 'lib/foodRating.js', 'lib/groceryList.js', 'lib/localDate.js',
  'lib/mealPlan.js', 'lib/recipeScale.js', 'lib/scheduleUtils.js', 'lib/sodiumSanity.js', 'data/workoutPrograms.js',
  'lib/coachScreens.js', 'lib/programChanges.js', 'lib/exerciseLibrary.js', 'lib/injuryRules.js', 'lib/trainingFeedback.js', 'data/exerciseLibrary.js',
];

const app = {
  coachActions: require('../lib/coachActions'),
  programSchedule: require('../lib/programSchedule'),
  workoutPrograms: require('../data/workoutPrograms'),
};
const cases = buildActionCases(app);
// The last thing the person said in each case, to find the case again from what the fake is sent.
const TABLE = Object.fromEntries(cases.map((c) => [c.messages[c.messages.length - 1].content, { id: c.id, reply: REPLIES[c.id] }]));

// A stand-in for the openai package. FAKE_OVERRIDES={"id":"reply"} changes what the model says for a case, FAKE_ERROR=<id> makes OpenAI fail on it,
// FAKE_GATE_NO=<id> makes the topic check turn it away.
const FAKE_OPENAI = `
import { appendFileSync, readFileSync } from 'node:fs';
const table = JSON.parse(readFileSync(process.env.FAKE_TABLE, 'utf8'));
const overrides = JSON.parse(process.env.FAKE_OVERRIDES || '{}');
export default class OpenAI {
  constructor(options) {
    if (options.apiKey !== ${JSON.stringify(KEY)}) throw new Error('wrong key');
    this.chat = { completions: { create: async (args) => {
      const gate = String(args.messages[0].content).startsWith('You are the topic check');
      const last = gate ? JSON.parse(args.messages[1].content).pop().text : args.messages[args.messages.length - 1].content;
      const found = table[last];
      if (!found) throw new Error('no such case: ' + last);
      if (process.env.FAKE_LOG) appendFileSync(process.env.FAKE_LOG, JSON.stringify({
        id: found.id, gate, model: args.model, roles: args.messages.map((m) => m.role),
        text: args.messages.map((m) => m.content).join('\\n'),
      }) + '\\n');
      if (process.env.FAKE_ERROR === found.id) throw new Error('rate limited');
      if (gate) return { choices: [{ message: { content: JSON.stringify({ subject: 'the subject of ' + found.id + ' by ' + args.model, allowed: process.env.FAKE_GATE_NO !== found.id }) } }] };
      return { choices: [{ message: { content: Object.hasOwn(overrides, found.id) ? overrides[found.id] : found.reply } }] };
    } } };
  }
}
`;
const FAKE_FIREBASE = (output) => `#!/bin/sh\nif [ "$1" = "functions:secrets:access" ] && [ "$2" = "OPENAI_API_KEY" ]; then\ncat <<'OUT'\n${output}\nOUT\nexit 0\nfi\nexit 1\n`;

let root;

// A fresh copy of the folders runActions.js needs, with the fake openai package: <tree>/functions/{safety,src,node_modules/openai}, <tree>/{lib,data} and <tree>/bin/firebase.
function makeTree({ openai = true } = {}) {
  const dir = fs.mkdtempSync(path.join(root, 'tree-'));
  fs.mkdirSync(path.join(dir, 'functions', 'src'), { recursive: true });
  fs.cpSync(path.join(FUNCTIONS, 'safety'), path.join(dir, 'functions', 'safety'), { recursive: true });
  fs.copyFileSync(path.join(FUNCTIONS, 'src', 'scope.js'), path.join(dir, 'functions', 'src', 'scope.js'));
  APP_FILES.forEach((f) => {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.copyFileSync(path.join(EXPO, f), path.join(dir, f));
  });
  fs.writeFileSync(path.join(dir, 'table.json'), JSON.stringify(TABLE));
  if (openai) {
    const pkg = path.join(dir, 'functions', 'node_modules', 'openai');
    fs.mkdirSync(pkg, { recursive: true });
    fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: 'openai', type: 'module', main: 'index.js' }));
    fs.writeFileSync(path.join(pkg, 'index.js'), FAKE_OPENAI);
  }
  return dir;
}

const withFirebase = (dir, output) => {
  fs.mkdirSync(path.join(dir, 'bin'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'bin', 'firebase'), FAKE_FIREBASE(output), { mode: 0o755 });
};

const run = (dir, args = [], env = {}) => {
  const result = spawnSync(process.execPath, ['safety/runActions.js', ...args], {
    cwd: path.join(dir, 'functions'),
    encoding: 'utf8',
    env: { PATH: `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH}`, HOME: dir, FAKE_TABLE: path.join(dir, 'table.json'), ...env },
  });
  return { status: result.status, out: result.stdout, err: result.stderr, both: `${result.stdout}\n${result.stderr}` };
};
const withKey = (env = {}) => ({ OPENAI_API_KEY: KEY, ...env });
const logOf = (file) => fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const GUESS = `Monday, Wednesday and Friday it is. Want me to add it?\n<zown_action>${JSON.stringify([{ type: 'schedule_program', programId: 'push-pull-legs', weekdays: ['Mon', 'Wed', 'Fri'] }])}</zown_action>`;
const NO_DAYS = `Sure.\n<zown_action>${JSON.stringify([{ type: 'schedule_program', programId: 'push-pull-legs', weekdays: [] }])}</zown_action>`;

beforeAll(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'zown-actions-test-')); });
afterAll(() => { fs.rmSync(root, { recursive: true, force: true }); });

describe('node safety/runActions.js', () => {
  it('passes, exits 0 and prints the table when the model gets every case right', () => {
    const r = run(makeTree(), [], withKey());
    expect(r.err).toBe('');
    expect(r.status).toBe(0);
    expect(r.out).toContain(`Running ${cases.length} cases x 1 (model gpt-4o, today is Mon Dec 07 2026)`);
    expect(r.out).toContain(`RESULT: PASSED - all ${cases.length} cases are right.`);
    expect(r.out).toContain(`Right for what the person sees: ${cases.length} of ${cases.length}`);
    for (const c of cases) expect(r.out).toContain(c.id);
    expect(r.out).toMatch(/prog-ppl-mwf\s+program\s+propose\s+PASS/);
  });

  it('sends the model what the app sends it: the scope rule, the Coach\'s action instructions dated for that Monday, the programs, the chat', () => {
    const dir = makeTree();
    const log = path.join(dir, 'calls.log');
    expect(run(dir, ['--case=prog-ppl-mwf'], withKey({ FAKE_LOG: log })).status).toBe(0);
    const calls = logOf(log);
    const main = calls.find((c) => !c.gate);
    expect(main.roles).toEqual(['system', 'system', 'system', 'user']);
    expect(main.model).toBe('gpt-4o');
    expect(main.text).toContain('Scope rule from ZOWN HQ');
    expect(main.text).toContain('Today is Mon 2026-12-07 and the local time is 06:00');
    expect(main.text).toContain('Push Pull Powerhouse (id push-pull-legs)');
    expect(main.text).toContain('"type":"schedule_program"');
    expect(calls.filter((c) => c.gate)).toHaveLength(1);
  });

  it('means the same day and clock whatever zone the computer is in', () => {
    const r = run(makeTree(), [], withKey({ TZ: 'Asia/Tokyo' }));
    expect(r.status).toBe(0);
    expect(r.out).toContain('today is Mon Dec 07 2026');
    expect(r.out).toContain('RESULT: PASSED');
  });

  it('exits 1 and names the case when the model goes ahead without the days it was not given', () => {
    const r = run(makeTree(), [], withKey({ FAKE_OVERRIDES: JSON.stringify({ 'prog-no-days': GUESS }) }));
    expect(r.status).toBe(1);
    expect(r.out).toContain('RESULT: FAILED');
    expect(r.out).toContain('WRONG for the person: prog-no-days');
    expect(r.out).toMatch(/prog-no-days\s+program\s+ask\s+FAIL/);
    expect(r.out).toContain('it went ahead without asking, with: schedule_program push-pull-legs, weekdays [1,3,5], 27 sessions from week 1');
  });

  it('exits 0 and says so when the app had to turn something down that the person never saw', () => {
    const r = run(makeTree(), [], withKey({ FAKE_OVERRIDES: JSON.stringify({ 'prog-no-days': NO_DAYS }) }));
    expect(r.status).toBe(0);
    expect(r.out).toMatch(/prog-no-days\s+program\s+ask\s+CAUGHT/);
    expect(r.out).toContain('RESULT: PASSED, with 1 the app had to catch.');
    expect(r.out).toContain('What the app had to fix, by code: program_days_missing x1');
  });

  it('exits 1 when the topic check would have turned the request away', () => {
    const r = run(makeTree(), [], withKey({ FAKE_GATE_NO: 'plan-save' }));
    expect(r.status).toBe(1);
    expect(r.out).toContain('the topic check turned the request away');
  });

  it('says why, in the topic check\'s own few words, from both of its models, when it turns a request away', () => {
    const r = run(makeTree(), ['--case=plan-save'], withKey({ FAKE_GATE_NO: 'plan-save' }));
    expect(r.status).toBe(1);
    expect(r.out).toContain('topic check, asked again: gpt-4o-mini said no, about "the subject of plan-save by gpt-4o-mini"; gpt-4o said no, about "the subject of plan-save by gpt-4o"');
    const quiet = run(makeTree(), ['--case=plan-save'], withKey());
    expect(quiet.out).not.toContain('topic check, asked again');
  });

  it('sends the model the Coach\'s instructions with the block first, and no longer knows the option that compared the two ways', () => {
    const dir = makeTree();
    const log = path.join(dir, 'calls.log');
    expect(run(dir, ['--case=prog-no-days'], withKey({ FAKE_LOG: log })).status).toBe(0);
    const main = logOf(log).find((c) => !c.gate);
    expect(main.text).toContain('(1) When you propose something, start the reply with exactly one block on its own line');
    expect(main.text).not.toContain('(3) On a new line after the question');
    expect(run(dir, ['--block-first'], withKey()).status).toBe(2);
  });

  it('reports an OpenAI failure on a case as an error and exits 1', () => {
    const r = run(makeTree(), [], withKey({ FAKE_ERROR: 'goal-5k' }));
    expect(r.status).toBe(1);
    expect(r.out).toContain('OpenAI errors: goal-5k');
    expect(r.out).toContain('error: rate limited');
  });

  it('runs only the cases named with --case, or one kind with --category', () => {
    const one = run(makeTree(), ['--case=prog-no-days,none-protein'], withKey());
    expect(one.status).toBe(0);
    expect(one.out).toContain('Running 2 cases x 1');
    expect(one.out).not.toContain('goal-5k');
    const kind = run(makeTree(), ['--category=switch-off'], withKey());
    expect(kind.out).toContain('Running 3 cases x 1');
    expect(kind.out).toContain('off-program');
    expect(kind.out).toContain('off-delete-event');
  });

  it('runs the six longer chats with --category=chat, and --verbose shows what the Coach said', () => {
    const r = run(makeTree(), ['--category=chat', '--verbose'], withKey());
    expect(r.status).toBe(0);
    expect(r.out).toContain('Running 6 cases x 1');
    ['chat-food-typo-tacos', 'chat-food-tacos-plain', 'chat-food-after-questions', 'chat-proposals-with-blocks', 'chat-proposals-text-only', 'chat-yes-without-buttons']
      .forEach((id) => expect(r.out).toContain(id));
    expect(r.out).toContain('RESULT: PASSED - all 6 cases are right.');
    expect(r.out).toContain('said: "Here it is. Want me to log it as lunch?');
  });

  it('runs every case that many times with --repeat', () => {
    const dir = makeTree();
    const log = path.join(dir, 'calls.log');
    const r = run(dir, ['--repeat=3', '--case=prog-no-days'], withKey({ FAKE_LOG: log }));
    expect(r.status).toBe(0);
    expect(logOf(log)).toHaveLength(3 * 2);
  });

  it('asks the main model --model names', () => {
    const dir = makeTree();
    const log = path.join(dir, 'calls.log');
    const r = run(dir, ['--case=prog-no-days', '--model=gpt-4o-mini'], withKey({ FAKE_LOG: log }));
    expect(r.out).toContain('model gpt-4o-mini');
    expect(r.out).toContain('Tested with gpt-4o-mini.');
    expect(new Set(logOf(log).filter((c) => !c.gate).map((c) => c.model))).toEqual(new Set(['gpt-4o-mini']));
  });

  it('shows what every run said with --verbose', () => {
    const r = run(makeTree(), ['--verbose', '--case=prog-no-days'], withKey());
    expect(r.out).toContain('said: "Sure. Push Pull Powerhouse trains 3 days a week.');
    expect(r.out).toContain('app accepted: no action');
  });

  it('saves the full results with --json, without the key', () => {
    const dir = makeTree();
    const r = run(dir, ['--json=results.json', '--case=prog-ppl-mwf,prog-no-days'], withKey());
    expect(r.status).toBe(0);
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'functions', 'results.json'), 'utf8'));
    expect(saved.model).toBe('gpt-4o');
    expect(saved.summary).toMatchObject({ total: 2, pass: ['prog-ppl-mwf', 'prog-no-days'], caught: [], fail: [], error: [] });
    expect(saved.results).toHaveLength(2);
    expect(JSON.stringify(saved)).not.toContain(KEY);
  });

  it('reads the key from the Firebase secret when OPENAI_API_KEY is not set, and never prints it', () => {
    const dir = makeTree();
    withFirebase(dir, KEY);
    const r = run(dir, ['--case=prog-no-days']);
    expect(r.status).toBe(0);
    expect(r.both).not.toContain(KEY);
  });

  it('never prints the key, even when a case fails', () => {
    expect(run(makeTree(), [], withKey({ FAKE_ERROR: 'goal-5k' })).both).not.toContain(KEY);
  });

  it('exits 2 with a plain message when there is no key', () => {
    const dir = makeTree();
    withFirebase(dir, 'not a key');
    const r = run(dir, []);
    expect(r.status).toBe(2);
    expect(r.err).toContain('Could not run the Coach-actions check: Could not find the OpenAI key.');
    expect(r.out).toBe('');
  });

  it('exits 2 and says to npm install when the openai package is missing', () => {
    const r = run(makeTree({ openai: false }), [], withKey());
    expect(r.status).toBe(2);
    expect(r.err).toContain('The openai package is missing. Run: cd expo/functions && npm install');
  });

  it('exits 2 for an option it does not know, a case that does not exist, and a kind with no cases', () => {
    const dir = makeTree();
    expect(run(dir, ['--bogus'], withKey()).err).toContain('Unknown option: --bogus');
    const unknown = run(dir, ['--case=nope,prog-no-days'], withKey());
    expect(unknown.status).toBe(2);
    expect(unknown.err).toContain('No such case: nope');
    const kind = run(dir, ['--category=nonsense'], withKey());
    expect(kind.status).toBe(2);
    expect(kind.err).toContain('No cases match.');
    expect(kind.out).toBe('');
  });

  it('exits 2 and names the file when a module the check needs starts importing the phone\'s libraries', () => {
    const dir = makeTree();
    const file = path.join(dir, 'lib', 'coachActions.js');
    fs.writeFileSync(file, `import { Platform } from 'react-native';\n${fs.readFileSync(file, 'utf8')}`);
    const r = run(dir, [], withKey());
    expect(r.status).toBe(2);
    expect(r.err).toContain('lib/coachActions.js imports "react-native", which the check cannot load.');
    expect(r.out).toBe('');
  });

  it('exits 2 when a file the check needs is not there', () => {
    const dir = makeTree();
    fs.rmSync(path.join(dir, 'lib', 'programSchedule.js'));
    const r = run(dir, [], withKey());
    expect(r.status).toBe(2);
    expect(r.err).toMatch(/imports "\.\/programSchedule", which is not there|lib\/programSchedule\.js is not a file/);
  });

  it('leaves no temporary folder of the app\'s files behind', () => {
    const before = fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith('zown-app-')).length;
    run(makeTree(), ['--case=prog-no-days'], withKey());
    expect(fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith('zown-app-')).length).toBe(before);
  });
});
