// The Coach is told to start a proposal with the action block, then the words and the question. It was told to end with the block first, and the real
// model (functions/safety/runActions.js, docs/SAFETY_TESTS.md) left it out in about half the runs of several requests, which leaves the person with no
// Yes and No buttons and a "yes" that confirms nothing; told to start with it, it was right in all 18 runs of six requests, four of which it had
// failed before. These tests keep the wording that was run, and keep the code that reads the reply finding the block wherever it is.
import { buildActionInstructions, extractCoachAction, hasActionBlock, endsWithQuestion, ACTION_TAG } from '../lib/coachActions';

const NOW = new Date(2026, 11, 7, 6, 0, 0, 0);
const PLAIN_TEXT_RULE = 'Write all replies as plain text: do not use markdown symbols such as # or **.';

describe.each([['the calendar on', true], ['the calendar off', false]])('the Coach instructions, %s', (_label, calendar) => {
  const text = buildActionInstructions(NOW, { calendar });

  it('tell it to start with the block, and say that without the block there are no buttons and "yes" does nothing', () => {
    expect(text).toContain(`(1) Start the reply with exactly one block on its own line: <${ACTION_TAG}>JSON</${ACTION_TAG}>`);
    expect(text).toContain('The app hides this block and shows Yes and No buttons, and nothing is created unless they tap Yes');
    expect(text).toContain('without it there are no buttons and their "yes" does nothing');
    expect(text).toContain('(2) After the block, write in plain text a short summary of what you would create, and end it with one yes/no question');
  });

  it('give one complete example, the block and then the question', () => {
    expect(text).toContain(`a reply that starts with <${ACTION_TAG}>[{"type":"log_water","glasses":2}]</${ACTION_TAG}> and then, on a new line, says: "Nice work staying hydrated. I'll log 2 glasses of water for today. Want me to do that?"`);
  });

  it('say the same for moving, swapping and logging, and for opening a screen', () => {
    expect(text).toMatch(/follow the same steps: the block first, then say what you would do and ask yes or no/);
    expect(text).toContain(`its first line must be the <${ACTION_TAG}> block`);
    expect(text).toContain('start with the open_screen block, then tell them to tap the button');
  });

  it('begin by deciding what the reply is: a question first when something cannot be guessed, a normal answer for a question, and only then a proposal', () => {
    const decide = text.indexOf('Decide first what the reply is.');
    expect(decide).toBeGreaterThan(-1);
    expect(text).toContain('If you are missing something you cannot guess (which days they can train, which unit their weight is in, which event they mean, or a program that is not in your list), ask one short question and send no block.');
    expect(text).toContain('If they only asked a question or want advice, answer normally and send no block. Otherwise you are proposing something, and then:');
    expect(decide).toBeLessThan(text.indexOf('(1) Start the reply with exactly one block'));
  });

  it('say that what they ask for in the app is never off topic, including when the Coach has to ask or cannot do it as asked, and that a reply with nothing proposed has no block', () => {
    expect(text).toContain('Everything they ask you to log, set, schedule, change, swap or open in the app is about their fitness and is never off topic, including when you must ask them something first or cannot do it as asked: then say so in a normal reply with no block.');
    expect(text).toContain('A reply that proposes nothing has no block.');
  });

  it('say that the date or time frame they give is the deadline of a goal', () => {
    expect(text).toContain('When they give a date or a time frame ("by the end of January"), send it as the deadline.');
  });

  it('say that a start time, a start date, a portion size and the numbers of a food are estimated and not asked for, while days and units still are', () => {
    expect(text).toContain('A start time, a start date, a portion size and the nutrition numbers of a food are never essential: use a sensible default or your own estimate, say so in your summary, and send the block.');
    expect(text).toContain('If you are missing something essential (for example which days they can train), ask one short question first instead of guessing');
  });

  it('no longer say to end with the block', () => {
    ['(3) On a new line after the question', 'must always end with the', 'it must end with the', 'three steps', 'add the block.'].forEach((s) => expect(text).not.toContain(s));
  });

  it('close with the check before sending, then the plain-text rule, and keep the shapes of the actions', () => {
    expect(text.endsWith(PLAIN_TEXT_RULE)).toBe(true);
    const check = text.slice(text.lastIndexOf('Before you send a reply, check it.'));
    expect(check.endsWith(PLAIN_TEXT_RULE)).toBe(true);
    expect(check.length).toBeLessThan(PLAIN_TEXT_RULE.length + 500);
    ['"type":"log_water"', '"type":"log_weight"', '"type":"log_food"', '"type":"swap_exercise"', '"type":"open_screen"', '"type":"workout_plan"', '"type":"goal"'].forEach((s) => expect(text).toContain(s));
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

  it('still reads a block at the end, and shows no raw JSON when the block is not closed', () => {
    const last = `Want me to log 2 glasses?\n<${ACTION_TAG}>[{"type":"log_water","glasses":2}]</${ACTION_TAG}>`;
    expect(extractCoachAction(last)).toEqual({ text: 'Want me to log 2 glasses?', actions: [{ type: 'log_water', glasses: 2 }] });
    expect(extractCoachAction(reply.slice(0, reply.indexOf('</'))).text).toBe('');
  });
});
