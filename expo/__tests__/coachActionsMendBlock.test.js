// The smaller model, which answers Free accounts, ended every nested action it wrote unreadably the same way: ...}]} where ...}]}] was needed, a list
// missing its last bracket (docs/SAFETY_TESTS.md, the unreadable blocks of the 8 requests run three times each). The app now adds missing closing brackets,
// and only those, to a block the model closed with its tag. These tests keep that narrow: every block below that is not mended is one that was cut off or
// is wrong in another way, and stays unreadable.
import { extractCoachAction, hasActionBlock, normalizeActions, ACTION_TAG } from '../lib/coachActions';
import { replyProblems } from '../lib/coachFeedback';

const block = (content) => `<${ACTION_TAG}>${content}</${ACTION_TAG}>`;
const ASK = 'Want me to do that?';

// The blocks the smaller model really wrote, as the report showed them.
const REAL = {
  swap: '[{"type":"swap_exercise","swaps":[{"programId":"push-pull-legs","day":"Pull","replace":"Lat Pulldown","with":"Pull-Up"}]}',
  schedule: '[{"type":"schedule","events":[{"title":"5k Run","kind":"run","date":"2026-12-08","time":"06:30","notes":""}]}',
  change: '[{"type":"calendar_change","changes":[{"eventId":"prog-push-pull-legs-w1-d1","on":"2026-12-04","do":"move","date":"2026-12-08","time":"07:00","all":false}]}',
  changeTwo: '[{"type":"calendar_change","changes":[{"eventId":"run-tuesday","on":"2026-12-08","do":"delete"},{"eventId":"run-thursday","on":"2026-12-10","do":"delete"}]}',
  food: '[{"type":"log_food","foods":[{"name":"Scrambled Eggs","meal":"breakfast","calories":140,"protein":12,"carbs":1,"fat":9},{"name":"Toast","meal":"breakfast","calories":80,"protein":3,"carbs":15,"fat":1}]}',
};

describe('a block that lacks its last closing brackets, and was closed with its tag', () => {
  it.each(Object.entries(REAL))('is read, and says it was mended: %s', (_name, content) => {
    const result = extractCoachAction(`${block(content)}\nI will do something. ${ASK}`);
    expect(result.actions).toHaveLength(1);
    expect(result.repaired).toBe(true);
    expect(result.text).toBe(`I will do something. ${ASK}`);
  });

  it('gives the same actions as the block written correctly', () => {
    Object.values(REAL).forEach((content) => {
      const right = extractCoachAction(block(`${content}]`));
      const mended = extractCoachAction(block(content));
      expect(right.repaired).toBeUndefined();
      expect(mended.actions).toEqual(right.actions);
    });
  });

  it('is read when it is missing more than the list, up to three brackets', () => {
    expect(extractCoachAction(block('[{"type":"log_water","glasses":2}')).actions).toEqual([{ type: 'log_water', glasses: 2 }]);
    expect(extractCoachAction(block('{"actions":[{"type":"log_water","glasses":2}')).actions).toEqual([{ type: 'log_water', glasses: 2 }]);
    expect(extractCoachAction(block('[{"type":"goal","goals":[{"title":"Run 5k","target":5,"unit":"km"}')).actions).toHaveLength(1);
  });

  it('keeps brackets, braces and quotes inside a string as the text they are', () => {
    const content = '[{"type":"log_food","foods":[{"name":"Eggs ] { \\" } [ x","meal":"breakfast","calories":140,"protein":12,"carbs":1,"fat":9}]}';
    const { actions, repaired } = extractCoachAction(block(content));
    expect(repaired).toBe(true);
    expect(actions[0].foods[0].name).toBe('Eggs ] { " } [ x');
  });

  it('is read behind a code fence, and when words come before the block', () => {
    expect(extractCoachAction(`Sure.\n${block(`\`\`\`json\n${REAL.swap}\n\`\`\``)}\n${ASK}`).repaired).toBe(true);
  });

  it('goes through the same checks as any block: what the app cannot use is still dropped', () => {
    const { actions } = extractCoachAction(block('[{"type":"delete_everything","things":[{"a":1}]}'));
    const normalized = normalizeActions(actions, { user: { uid: 'u1' }, calendar: true });
    expect(normalized.actions).toEqual([]);
  });
});

describe('a block that is not only missing brackets stays unreadable', () => {
  const unreadable = (reply) => {
    const result = extractCoachAction(reply);
    expect(result.actions).toBeNull();
    expect(result.repaired).toBeUndefined();
    expect(hasActionBlock(reply)).toBe(true);
    return result;
  };

  it('with no closing tag, where the reply was probably cut off', () => {
    expect(unreadable(`<${ACTION_TAG}>${REAL.swap}`).text).toBe('');
    unreadable(`<${ACTION_TAG}>${REAL.swap}\n${ASK}`);
  });

  it('cut off inside a string, after a comma or after a colon', () => {
    unreadable(block('[{"type":"swap_exercise","swaps":[{"programId":"push-pull-legs","day":"Pu'));
    unreadable(block('[{"type":"log_food","foods":[{"name":"Eggs }'));
    unreadable(block('[{"type":"log_water","glasses":2},'));
    unreadable(block('[{"type":"log_water","glasses":'));
    unreadable(block('[{"type":"log_water","glasses"'));
  });

  it('missing more than three brackets', () => {
    unreadable(block('[[[[{"type":"log_water","glasses":2}'));
  });

  it('with a bracket that closes something that is not open, or the wrong kind', () => {
    unreadable(block('[{"type":"log_water","glasses":2]}'));
    unreadable(block('{"type":"log_water","glasses":2}]'));
  });

  it('that is the word JSON, or broken in another way', () => {
    unreadable(block('JSON'));
    unreadable(block('{not json'));
    unreadable(block('[{"type":"log_water","glasses":2,}]'));
    unreadable(block(''));
  });
});

describe('a block that was fine', () => {
  it('has no repaired key, so what it returns is the same as before', () => {
    expect(extractCoachAction(`${block('[{"type":"log_water","glasses":2}]')}\n${ASK}`)).toEqual({ text: ASK, actions: [{ type: 'log_water', glasses: 2 }] });
  });
});

describe('counting a mended block', () => {
  const user = { uid: 'u1' };
  const codes = (reply) => {
    const { actions: rawActions, repaired } = extractCoachAction(reply);
    const normalized = rawActions ? normalizeActions(rawActions, { user, calendar: true }) : null;
    return replyProblems({ hadBlock: hasActionBlock(reply), rawActions, normalized, repaired });
  };

  it('is block_repaired, and not block_unreadable', () => {
    expect(codes(block(REAL.swap))).not.toContain('block_unreadable');
    expect(codes(block('[{"type":"log_water","glasses":2}'))).toEqual(['block_repaired']);
  });

  it('comes after the other codes, and does not hide nothing_valid', () => {
    expect(codes(block('[{"type":"delete_everything","things":[{"a":1}]}'))).toEqual(['nothing_valid', 'block_repaired']);
  });

  it('is not counted for a block that was fine, or for one that stayed unreadable', () => {
    expect(codes(block('[{"type":"log_water","glasses":2}]'))).toEqual([]);
    expect(codes(block('{not json'))).toEqual(['block_unreadable']);
    expect(replyProblems({ hadBlock: true, rawActions: null, normalized: null, repaired: true })).toEqual(['block_unreadable']);
  });
});
