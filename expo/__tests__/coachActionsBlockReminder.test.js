// The real model, run through the Coach-actions check three times a case, wrote the yes or no question and left out the action block on about
// two requests in three ("Want me to log those 3 glasses of water?"). Without the block the app shows no Yes and No buttons, so a typed "yes"
// confirms nothing. The instructions now say so, give one complete example, and close with a check the model reads just before the plain-text rule.
import { buildActionInstructions, ACTION_TAG } from '../lib/coachActions';

const NOW = new Date(2026, 11, 7, 6, 0, 0, 0);

describe.each([['the calendar on', true], ['the calendar off', false]])('the Coach instructions, %s', (_label, calendar) => {
  const text = buildActionInstructions(NOW, { calendar });

  it('says that without the block there are no buttons and "yes" does nothing', () => {
    expect(text).toContain('without it there are no buttons and their "yes" does nothing');
    expect(text).toContain('must always end with the block');
  });

  it('gives one complete example, question and block together', () => {
    expect(text).toContain(`Want me to do that?" and then, on a new line, <${ACTION_TAG}>[{"type":"log_water","glasses":2}]</${ACTION_TAG}>`);
  });

  it('closes with a check to make before sending, which covers the block and the screens it opens, then the plain-text rule', () => {
    const plain = 'Write all replies as plain text: do not use markdown symbols such as # or **.';
    const last = text.slice(text.lastIndexOf('Before you send a reply, check it.'));
    expect(last).toContain(`must end with the <${ACTION_TAG}> block`);
    expect(last).toContain('open_screen');
    expect(last.endsWith(plain)).toBe(true);
    expect(last.length).toBeLessThan(plain.length + 400);
  });
});
