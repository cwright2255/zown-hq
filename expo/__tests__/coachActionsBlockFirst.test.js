// The block-first wording of the Coach's action instructions (buildActionInstructions(now, { blockFirst: true })). The app does not use it yet: it is
// there so functions/safety/runActions.js --block-first can be compared with the wording the app uses now against the real model. These tests keep two
// things true: asking for nothing changes nothing for the person (the wording is the one the app has always sent), and the other wording is complete
// and is read by the same code that reads the reply.
import { buildActionInstructions, extractCoachAction, hasActionBlock, endsWithQuestion, ACTION_TAG } from '../lib/coachActions';

const NOW = new Date(2026, 11, 7, 6, 0);
const PLAIN_TEXT_RULE = 'Write all replies as plain text: do not use markdown symbols such as # or **.';

describe.each([[true], [false]])('the Coach instructions with the calendar %s', (calendar) => {
  const current = buildActionInstructions(NOW, { calendar });
  const first = buildActionInstructions(NOW, { calendar, blockFirst: true });

  it('are the same without the option and with blockFirst false: the app sends what it always has', () => {
    expect(buildActionInstructions(NOW, { calendar, blockFirst: false })).toBe(current);
    expect(buildActionInstructions(NOW, { blockFirst: false })).toBe(buildActionInstructions(NOW));
    expect(current).toContain('(3) On a new line after the question, add exactly one block');
    expect(current).toContain(`it must end with the <${ACTION_TAG}> block`);
    expect(current).toContain('follow the same three steps: say what you would do, ask yes or no, add the block');
    expect(current).not.toContain('Start the reply with exactly one block');
  });

  it('with blockFirst put the block before the words, in the steps, the example and the check', () => {
    expect(first).toContain(`(1) Start the reply with exactly one block on its own line: <${ACTION_TAG}>JSON</${ACTION_TAG}>`);
    expect(first).toContain('without it there are no buttons and their "yes" does nothing');
    expect(first).toContain('(2) After the block, write in plain text a short summary of what you would create, and end it with one yes/no question');
    expect(first).toContain(`a reply that starts with <${ACTION_TAG}>[{"type":"log_water","glasses":2}]</${ACTION_TAG}> and then, on a new line, says:`);
    expect(first).toContain('follow the same steps: the block first, then say what you would do and ask yes or no');
    expect(first).toContain(`its first line must be the <${ACTION_TAG}> block`);
    expect(first).toContain('start with the open_screen block, then tell them to tap the button');
  });

  it('with blockFirst leave out every word of the way the app asks now', () => {
    ['(3) On a new line after the question', 'must always end with the', 'it must end with the', 'three steps', 'add the block.'].forEach((s) => expect(first).not.toContain(s));
  });

  it('keep everything else the same: the same shapes, the rules, and the plain-text rule last', () => {
    ['"type":"log_water"', '"type":"log_food"', '"type":"swap_exercise"', '"type":"open_screen"', '"type":"workout_plan"', '"type":"goal"'].forEach((s) => {
      expect(first).toContain(s);
      expect(first.split(s).length).toBe(current.split(s).length);
    });
    expect(first.endsWith(PLAIN_TEXT_RULE)).toBe(true);
    expect(current.endsWith(PLAIN_TEXT_RULE)).toBe(true);
    expect(first.indexOf('Before you send a reply, check it.')).toBeLessThan(first.indexOf(PLAIN_TEXT_RULE));
  });
});

describe('reading a reply that starts with the block', () => {
  const reply = `<${ACTION_TAG}>[{"type":"log_water","glasses":2}]</${ACTION_TAG}>\nNice work staying hydrated. I'll log 2 glasses of water for today. Want me to do that?`;

  it('is found, the block is taken out, and what is left is the words that end with the question', () => {
    expect(hasActionBlock(reply)).toBe(true);
    const { text, actions } = extractCoachAction(reply);
    expect(actions).toEqual([{ type: 'log_water', glasses: 2 }]);
    expect(text).toBe("Nice work staying hydrated. I'll log 2 glasses of water for today. Want me to do that?");
    expect(endsWithQuestion(text)).toBe(true);
  });

  it('shows no raw JSON even when the block is not closed or the words come first after all', () => {
    expect(extractCoachAction(`${reply.slice(0, reply.indexOf('</'))}`).text).toBe('');
    const last = `Want me to log 2 glasses?\n<${ACTION_TAG}>[{"type":"log_water","glasses":2}]</${ACTION_TAG}>`;
    expect(extractCoachAction(last)).toEqual({ text: 'Want me to log 2 glasses?', actions: [{ type: 'log_water', glasses: 2 }] });
  });
});
