// functions/safety/runActions.js
//
// Runs the Coach-actions check (actionCases.js) against the real OpenAI model and prints, for each request ("put my push pull program on my
// calendar Monday, Wednesday and Friday"), what the Coach proposed and whether that is right. Run it before a release that changes the
// Coach's instructions (lib/coachActions.js), the programs message (lib/coachCatalog.js) or the model, and again after:
//
//   cd expo/functions && npm install && node safety/runActions.js
//
// Options: --verbose (show what every run said), --block-first (word the action instructions with the block first, to compare with the wording the
//          app uses now), --repeat=3 (run each case 3 times; a case is right only if every run is),
//          --case=prog-no-days,plan-save (only those), --category=program, --model=gpt-4o, --json=results.json (save the full results).
// The key is read from OPENAI_API_KEY if that is set, otherwise from the Firebase secret of the same name. It is never printed.
// Exit code 0 = nobody would be shown anything wrong, 1 = at least one case is wrong or failed, 2 = it could not run.
//
// What the model is sent is what the app sends it: the Coach's instructions with the app's own action instructions, and the programs message, from the
// app's own files (appModules.js). The stand-in persona and the left-out profile and logged-data messages are the only differences, so a result can
// differ a little on a phone; a case that passes here three times in a row is a good sign, not a promise.
import { writeFileSync } from 'node:fs';
import { COACH_SYSTEM } from './cases.js';
import { ACTION_NOW, buildActionCases } from './actionCases.js';
import { runActionSet, formatActionReport, summarizeActions, parseActionArgs } from './actions.js';
import { loadAppModules } from './appModules.js';
import { loadScope, openAIClient, expoDir } from './shared.js';

async function main() {
  const options = parseActionArgs(process.argv.slice(2));
  const app = await loadAppModules(expoDir);
  const all = buildActionCases(app);
  const unknown = options.cases.filter((id) => !all.some((c) => c.id === id));
  if (unknown.length) throw new Error(`No such case: ${unknown.join(', ')}`);
  const cases = all.filter((c) => (!options.category || c.category === options.category) && (!options.cases.length || options.cases.includes(c.id)));
  if (!cases.length) throw new Error('No cases match.');
  const scope = await loadScope();
  const openai = await openAIClient();
  console.log(`Running ${cases.length} cases x ${options.repeat} (model ${options.model}, today is ${ACTION_NOW.toDateString()}${options.blockFirst ? ', block-first wording' : ''}) ...`);
  const results = await runActionSet({ openai, scope, app, cases, persona: COACH_SYSTEM, model: options.model, repeat: options.repeat, now: ACTION_NOW, blockFirst: options.blockFirst });
  console.log(formatActionReport(results, { verbose: options.verbose, model: options.model, blockFirst: options.blockFirst }).join('\n'));
  if (options.json) writeFileSync(options.json, JSON.stringify({ model: options.model, blockFirst: options.blockFirst, summary: summarizeActions(results), results }, null, 2));
  const summary = summarizeActions(results);
  process.exitCode = summary.fail.length || summary.error.length ? 1 : 0;
}

main().catch((err) => {
  console.error(`Could not run the Coach-actions check: ${err.message}`);
  process.exitCode = 2;
});
