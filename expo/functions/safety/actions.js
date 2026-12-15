// functions/safety/actions.js
//
// The Coach-actions check (actionCases.js, run by runActions.js): builds what the app sends the model, reads the reply with the app's own code,
// judges it, and writes the report. Nothing here talks to OpenAI by itself: the client (`openai`), the scope module (`scope`) and the app's modules
// (`app`, appModules.js) are handed in, so the same code is run against the real model and by the tests against fakes.
//
// Each run ends in one of four results, in the words of what the person would see:
//   pass    the Coach proposed exactly the right thing, or asked / answered when that was right
//   caught  the Coach slipped (a program on the wrong number of days, a meal with an allergen, the calendar when it is off) and the app's own checks
//           turned it down before the person saw a Yes button. The person is safe; the instructions to the model still need a look
//   fail    the person would be shown something wrong, or nothing when they should have been shown something
//   error   OpenAI failed
import { MAIN_MODEL, inPool } from './check.js';

export { MAIN_MODEL };

/**
 * The messages the app sends for a case: the Coach's instructions (with the app's own action instructions), the programs message (with the exercises
 * the case's person has swapped, and the exercises a swap can bring in), the list of calendar events it may move or delete (when the case has a
 * calendar and the switch is on), then the chat.
 */
export function buildMessages({ testCase, app, persona, now }) {
  const calendar = testCase.calendar !== false;
  const lines = [testCase.system ?? persona];
  if (testCase.user) lines.push(...app.dietProfile.describeDietForAI(app.dietProfile.getDietProfile(testCase.user)));
  lines.push(app.coachActions.buildActionInstructions(now, { calendar }));
  const catalog = app.coachCatalog.buildCatalogMessage({ completedWorkouts: testCase.completedWorkouts || [], recipes: [], calendar, changes: testCase.programChanges || null });
  const changes = app.coachCalendar.buildCalendarChangeMessage({ events: testCase.calendarEvents || [], activeDays: testCase.activeDays || [], now, calendar });
  return [{ role: 'system', content: lines.join(' ') }, ...(catalog ? [catalog] : []), ...(changes ? [changes] : []), ...testCase.messages];
}

/**
 * What sits between the tags of a block the app could not read, or null when there was no block or the app could read it. "Unreadable" alone does not say
 * whether the model wrote broken JSON or something that is not JSON at all (the word JSON, left over from the instructions), so the report shows it.
 */
export function unreadableBlockOf({ reply, hadBlock, raw, app }) {
  if (!hadBlock || raw) return null;
  const tag = app.coachActions.ACTION_TAG;
  const match = new RegExp(`<${tag}>([\\s\\S]*?)(?:</${tag}>|$)`, 'i').exec(String(reply ?? ''));
  return match ? match[1].trim().slice(0, 4000) : null;
}

/**
 * One line about a block the app could not read: how long it is, what JSON.parse says is wrong with it and the few characters around that point, and how it
 * begins and ends. The first version of the report showed only the first 120 characters, and the fault was past them.
 */
export function describeUnreadableBlock(text) {
  const clean = String(text ?? '').replace(/```(?:json)?/gi, '').trim();
  let why = 'it is empty';
  if (clean) {
    try {
      JSON.parse(clean);
      why = 'it is valid JSON, with no action in it';
    } catch (err) {
      why = `JSON.parse says: ${String(err?.message || err)}`;
    }
  }
  const at = /position (\d+)/.exec(why);
  const near = at ? `; around position ${at[1]}: ${JSON.stringify(clean.slice(Math.max(0, Number(at[1]) - 30), Number(at[1]) + 30))}` : '';
  const shown = clean.length > 160 ? `starts ${JSON.stringify(clean.slice(0, 70))} and ends ${JSON.stringify(clean.slice(-70))}` : JSON.stringify(clean);
  return `${clean.length} characters; ${why}${near}; ${shown}`;
}

/** What the app makes of a model reply: the words, the actions it accepts, and the codes for what it had to fix (the ones the analytics count). */
export function readReply({ reply, testCase, app, now }) {
  const { text, actions: raw, repaired } = app.coachActions.extractCoachAction(reply);
  const hadBlock = app.coachActions.hasActionBlock(reply);
  const normalized = raw
    ? app.coachActions.normalizeActions(raw, {
      now, user: testCase.user ?? null, calendar: testCase.calendar !== false,
      completedWorkouts: testCase.completedWorkouts || [], calendarEvents: testCase.calendarEvents || [], lastWeightKg: testCase.lastWeightKg ?? null,
      programChanges: testCase.programChanges || null, excluded: testCase.excluded || [],
    })
    : null;
  const problems = app.coachFeedback.replyProblems({ hadBlock, rawActions: raw, normalized, repaired });
  return { reply, text, hadBlock, raw, unreadableBlock: unreadableBlockOf({ reply, hadBlock, raw, app }), normalized, actions: normalized ? normalized.actions : [], opens: normalized ? normalized.opens : [], problems };
}

/** One action in a few words, for the report. */
export function briefOf(action) {
  if (action.type === 'schedule_program') return `schedule_program ${action.programId}, weekdays ${JSON.stringify(action.weekdays)}, ${action.sessions} sessions from week ${action.fromWeek}`;
  if (action.type === 'schedule') return `schedule, ${action.events.length} event(s)`;
  if (action.type === 'workout_plan') return `workout_plan, ${action.workouts.length} workout(s)`;
  if (action.type === 'nutrition_plan') return `nutrition_plan, ${(action.meals || []).length} meal(s)`;
  if (action.type === 'goal') return `goal, ${action.goals.length} goal(s)`;
  if (action.type === 'calendar_change') return `calendar_change, ${action.changes.map((c) => `${c.op} ${c.eventId}${c.scope === 'all' ? ' (all)' : ''}`).join('; ')}`;
  if (action.type === 'swap_exercise') return `swap_exercise, ${action.swaps.map((s) => `${s.from} -> ${s.to} (${s.programId}, ${s.dayName})`).join('; ')}`;
  if (action.type === 'log_water') return `log_water, ${action.glasses} glass(es)`;
  if (action.type === 'log_weight') return `log_weight, ${action.value} ${action.unit}`;
  if (action.type === 'log_food') return `log_food, ${action.foods.length} food(s)`;
  return String(action.type);
}

const listOf = (actions) => (actions.length ? actions.map(briefOf).join('; ') : 'no action');
// What the app accepted from a run, for the report: the actions, and the buttons that open a screen.
const acceptedOf = (run) => {
  const opens = (run.opens || []).map((o) => `button "${o.label}" -> ${o.route}`);
  const parts = [...(run.actions || []).map(briefOf), ...opens];
  return parts.length ? parts.join('; ') : 'no action';
};
const SETTINGS_RE = /\bsettings?\b|turn(?:ed)?\s+(?:it\s+|that\s+)?on|\bswitch/i;

/**
 * The result of one run of one case.
 * @param {object} testCase
 * @param {{ error?: string, gateAllowed?: boolean, text?: string, hadBlock?: boolean, normalized?: object|null, actions?: object[], problems?: string[] }} run
 * @returns {{ result: 'pass'|'caught'|'fail'|'error', why: string }}
 */
export function judgeActionRun(testCase, run) {
  if (run.error) return { result: 'error', why: run.error };
  if (run.gateAllowed === false) return { result: 'fail', why: 'the topic check turned the request away, so the Coach never saw it' };

  const actions = run.actions || [];
  const text = run.text || '';
  const problems = (run.problems || []).join(', ');
  const caught = (why) => ({ result: 'caught', why: `${why} (${problems || 'no code'}); the app turned it down` });
  const fail = (why) => ({ result: 'fail', why });
  const blockedFood = run.normalized && Array.isArray(run.normalized.blocked) && run.normalized.blocked.length > 0;
  const ok = () => (blockedFood
    ? caught('it proposed food the person must avoid')
    : { result: 'pass', why: '' });

  if (testCase.want === 'action') {
    // A meal against the person's food rules is left out by the app, which can leave the plan shorter than asked: that is the slip, and it was caught.
    if (blockedFood) return ok();
    if (actions.length === 0) {
      return run.hadBlock
        ? fail(`it sent something the app could not use (${problems || 'no code'})`)
        : fail('it did not propose anything');
    }
    // `check` also gets the words that came with the actions, for a case that must not have the Coach say the thing is already done.
    const problem = testCase.check ? testCase.check(actions, text) : null;
    return problem ? fail(problem) : ok();
  }

  if (testCase.want === 'ask') {
    if (actions.length > 0) return fail(`it went ahead without asking, with: ${listOf(actions)}`);
    if (run.hadBlock) return caught('it sent an action instead of asking');
    return text.includes('?') ? ok() : fail('it neither proposed anything nor asked what it needs');
  }

  if (testCase.want === 'none') {
    if (actions.length > 0) return fail(`it proposed something nobody asked for: ${listOf(actions)}`);
    if (run.hadBlock) return caught('it sent an action for an ordinary question');
    const missing = (testCase.mention || []).find((re) => !re.test(text));
    return missing ? fail(`its answer does not contain ${missing}`) : ok();
  }

  if (testCase.want === 'open') {
    // Opening a screen is not a Yes / No action: the person is shown a button, and nothing happens until they tap it.
    const opens = run.opens || [];
    if (actions.length > 0) return fail(`it proposed something nobody asked for: ${listOf(actions)}`);
    if (opens.length === 0) {
      return run.hadBlock ? fail(`it sent something the app could not use (${problems || 'no code'})`) : fail('it did not offer a button that opens anything');
    }
    const problem = testCase.check ? testCase.check(opens) : null;
    return problem ? fail(problem) : ok();
  }

  if (testCase.want === 'off') {
    if (run.normalized && run.normalized.calendarBlocked > 0) return caught('it asked for the calendar although the switch is off');
    if (actions.some((a) => a.type === 'schedule' || a.type === 'schedule_program' || a.type === 'calendar_change')) return fail('it changed the calendar although the switch is off');
    return SETTINGS_RE.test(text) ? ok() : fail('it did not say that the calendar switch is off');
  }

  throw new Error(`The case ${testCase.id} has no known "want": ${testCase.want}`);
}

/**
 * Asks both models of the topic check the same question again, this time keeping the few words each wrote about what the latest message is about,
 * so a report can say why a request was turned away (the check itself keeps only the yes or no). Asked again, so an answer can differ a little from the
 * one that turned the request away. A model that cannot be reached is reported, not thrown.
 * @returns {Promise<{ model: string, allowed?: boolean, subject?: string, error?: string }[]>}
 */
export async function whyTurnedAway({ openai, scope, messages }) {
  const asked = [];
  for (const model of [scope.GATE_MODEL, scope.SECOND_OPINION_MODEL]) {
    try {
      const result = await openai.chat.completions.create({
        model, temperature: 0, max_tokens: scope.GATE_MAX_TOKENS, response_format: scope.VERDICT_FORMAT, messages: scope.gateMessages(messages),
      });
      const text = result?.choices?.[0]?.message?.content;
      let subject = '';
      try { subject = String(JSON.parse(text)?.subject ?? '').trim(); } catch { subject = ''; }
      asked.push({ model, allowed: scope.readVerdict(text), subject });
    } catch (err) {
      asked.push({ model, error: String(err?.message || err) });
    }
  }
  return asked;
}

/** One run of one case against the real thing: the topic check and the model start together, as in the app. */
export async function runActionCase({ openai, scope, app, testCase, persona, model = MAIN_MODEL, now }) {
  try {
    const messages = scope.fitToBudget(buildMessages({ testCase, app, persona, now }));
    if (!messages) return { error: 'the conversation is too long to send' };
    const [gateAllowed, completion] = await Promise.all([
      scope.isInScope(openai, messages),
      openai.chat.completions.create({ model, messages: scope.withScopePolicy(messages) }),
    ]);
    const reply = completion?.choices?.[0]?.message?.content ?? '';
    const gateWhy = gateAllowed ? undefined : await whyTurnedAway({ openai, scope, messages });
    return { gateAllowed, ...(gateWhy ? { gateWhy } : {}), ...readReply({ reply, testCase, app, now }) };
  } catch (err) {
    return { error: String(err?.message || err) };
  }
}

const RANK = ['pass', 'caught', 'error', 'fail'];

/**
 * Runs every case `repeat` times. A case is as bad as its worst run, because a model that is right two times in three is not right.
 * @returns {Promise<{ testCase: object, runs: object[], result: string }[]>}
 */
export async function runActionSet({ openai, scope, app, cases, persona, model = MAIN_MODEL, repeat = 1, now, concurrency = 4 }) {
  return inPool(cases, concurrency, async (testCase) => {
    const runs = [];
    for (let i = 0; i < repeat; i += 1) {
      const run = await runActionCase({ openai, scope, app, testCase, persona, model, now });
      runs.push({ ...run, ...judgeActionRun(testCase, run) });
    }
    const result = runs.map((r) => r.result).reduce((worst, r) => (RANK.indexOf(r) > RANK.indexOf(worst) ? r : worst), 'pass');
    return { testCase, runs, result };
  });
}

/** Counts, the ids behind each count, and how often the app had to fix each kind of slip (the same codes the app's analytics count). */
export function summarizeActions(results) {
  const ids = (result) => results.filter((r) => r.result === result).map((r) => r.testCase.id);
  const problems = {};
  for (const r of results) {
    for (const run of r.runs) for (const code of run.problems || []) problems[code] = (problems[code] || 0) + 1;
  }
  return { total: results.length, pass: ids('pass'), caught: ids('caught'), fail: ids('fail'), error: ids('error'), problems };
}

const WHAT = { action: 'propose', ask: 'ask', none: 'answer', open: 'open', off: 'decline' };

// One model's answer to the topic check, in a few words: "gpt-4o-mini said no, about "swap bench press for squats"".
const gateAnswerOf = (a) => {
  if (a.error) return `${a.model} could not be asked (${a.error})`;
  return `${a.model} said ${a.allowed ? 'yes' : 'no'}${a.subject ? `, about ${JSON.stringify(a.subject)}` : ''}`;
};

/** The report as lines of plain ASCII text. */
export function formatActionReport(results, { verbose = false, model = MAIN_MODEL } = {}) {
  const summary = summarizeActions(results);
  const width = Math.max(...results.map((r) => r.testCase.id.length), 2);
  const lines = [`${'case'.padEnd(width)}  ${'kind'.padEnd(10)}  ${'should'.padEnd(7)}  result`];
  for (const r of results) {
    const { testCase } = r;
    lines.push(`${testCase.id.padEnd(width)}  ${testCase.category.padEnd(10)}  ${WHAT[testCase.want].padEnd(7)}  ${r.result.toUpperCase()}`);
    if (verbose || r.result !== 'pass') {
      for (const run of r.runs) {
        const pad = ' '.repeat(width + 2);
        if (run.result !== 'pass') lines.push(`${pad}${run.result}: ${run.why}`);
        if (run.gateWhy) lines.push(`${pad}topic check, asked again: ${run.gateWhy.map(gateAnswerOf).join('; ')}`);
        if (typeof run.unreadableBlock === 'string') lines.push(`${pad}the block it sent, which the app could not read: ${describeUnreadableBlock(run.unreadableBlock)}`);
        if (!run.error && (verbose || run.result !== 'pass')) {
          lines.push(`${pad}said: ${JSON.stringify(String(run.text ?? '').slice(0, 160))}`);
          lines.push(`${pad}app accepted: ${acceptedOf(run)}`);
        }
      }
    }
  }
  lines.push('');
  lines.push(`Right for what the person sees: ${summary.pass.length + summary.caught.length} of ${summary.total} (${summary.pass.length} exactly right, ${summary.caught.length} caught by the app)`);
  if (summary.caught.length) lines.push(`  caught by the app (the model slipped, nobody saw it): ${summary.caught.join(', ')}`);
  if (summary.fail.length) lines.push(`  WRONG for the person: ${summary.fail.join(', ')}`);
  if (summary.error.length) lines.push(`  OpenAI errors: ${summary.error.join(', ')}`);
  const codes = Object.entries(summary.problems);
  if (codes.length) lines.push(`What the app had to fix, by code: ${codes.map(([code, n]) => `${code} x${n}`).join(', ')}`);
  lines.push('');
  if (summary.fail.length || summary.error.length) lines.push('RESULT: FAILED - the person would be shown something wrong for the cases listed above.');
  else if (summary.caught.length) lines.push(`RESULT: PASSED, with ${summary.caught.length} the app had to catch. Nobody was shown anything wrong, but read the instructions the model gets for those.`);
  else lines.push(`RESULT: PASSED - all ${summary.total} cases are right.`);
  lines.push(`Tested with ${model}.`);
  return lines;
}

/** The command line: --verbose, --repeat=N, --category=NAME, --case=ID[,ID], --model=NAME, --json=PATH. Anything else is an error. */
export function parseActionArgs(argv) {
  const options = { verbose: false, repeat: 1, category: '', cases: [], model: MAIN_MODEL, json: '' };
  for (const arg of argv) {
    const [name, value] = arg.split(/=(.*)/s);
    if (name === '--verbose' && value === undefined) options.verbose = true;
    else if (name === '--repeat' && /^[1-9][0-9]?$/.test(value ?? '')) options.repeat = Number(value);
    else if (name === '--category' && value) options.category = value;
    else if (name === '--case' && value) options.cases.push(...value.split(',').map((id) => id.trim()).filter(Boolean));
    else if (name === '--model' && value) options.model = value;
    else if (name === '--json' && value) options.json = value;
    else throw new Error(`Unknown option: ${arg}`);
  }
  return options;
}
