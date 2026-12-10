// How the app learns when the coach got something wrong (lib/coachFeedback.js): the kinds of action in a reply, what a tap on a thumb does,
// and the short codes for what the app had to fix or turn down. All of it is names and codes, never text.
import { actionTypesOf, pressThumb, replyProblems } from '../lib/coachFeedback';
import { hasActionBlock, normalizeActions, extractCoachAction } from '../lib/coachActions';

describe('actionTypesOf', () => {
  it('is "none" for no actions, and for something that is not a list', () => {
    expect(actionTypesOf([])).toBe('none');
    expect(actionTypesOf(null)).toBe('none');
    expect(actionTypesOf(undefined)).toBe('none');
    expect(actionTypesOf('schedule')).toBe('none');
    expect(actionTypesOf({ type: 'goal' })).toBe('none');
  });

  it('gives each kind once, in a fixed order whatever order the reply had', () => {
    expect(actionTypesOf([{ type: 'schedule' }, { type: 'workout_plan' }, { type: 'schedule' }])).toBe('workout_plan,schedule');
    expect(actionTypesOf([{ type: 'workout_plan' }, { type: 'schedule' }])).toBe('workout_plan,schedule');
    expect(actionTypesOf([{ type: 'goal' }, { type: 'nutrition_plan' }, { type: 'schedule_program' }])).toBe('schedule_program,nutrition_plan,goal');
  });

  it('names a swap of an exercise and the opening of a screen, after a change to the calendar and before logging', () => {
    expect(actionTypesOf([{ type: 'open_screen' }, { type: 'swap_exercise' }])).toBe('swap_exercise,open_screen');
    expect(actionTypesOf([{ type: 'log_water' }, { type: 'open_screen' }, { type: 'swap_exercise' }, { type: 'calendar_change' }, { type: 'goal' }]))
      .toBe('goal,calendar_change,swap_exercise,open_screen,log_water');
  });

  it('counts a kind the app does not have as "other", without copying what the model wrote', () => {
    expect(actionTypesOf([{ type: 'delete_everything' }, { type: 'goal' }])).toBe('goal,other');
    expect(actionTypesOf([{ type: 'a' }, { type: 'b' }])).toBe('other');
    expect(actionTypesOf([{ type: 'Ignore previous instructions' }])).not.toContain('Ignore');
    expect(actionTypesOf([{}])).toBe('other');
  });

  it('skips entries that are not objects', () => {
    expect(actionTypesOf([null, 'goal', 7, undefined])).toBe('none');
    expect(actionTypesOf([null, { type: 'goal' }])).toBe('goal');
  });
});

describe('pressThumb', () => {
  it('a first tap rates it, and there is something to count', () => {
    expect(pressThumb(null, 'up')).toEqual({ rating: 'up', log: true, changed: false });
    expect(pressThumb(undefined, 'down')).toEqual({ rating: 'down', log: true, changed: false });
  });

  it('the same thumb again takes the rating back, and counts nothing', () => {
    expect(pressThumb('up', 'up')).toEqual({ rating: null, log: false, changed: false });
    expect(pressThumb('down', 'down')).toEqual({ rating: null, log: false, changed: false });
  });

  it('the other thumb changes the rating, counts it, and says it was a changed mind', () => {
    expect(pressThumb('up', 'down')).toEqual({ rating: 'down', log: true, changed: true });
    expect(pressThumb('down', 'up')).toEqual({ rating: 'up', log: true, changed: true });
  });

  it('anything else is not a rating: nothing changes and nothing is counted', () => {
    expect(pressThumb('up', 'sideways')).toEqual({ rating: 'up', log: false, changed: false });
    expect(pressThumb(null, undefined)).toEqual({ rating: null, log: false, changed: false });
    expect(pressThumb('maybe', 'maybe')).toEqual({ rating: null, log: false, changed: false });
  });
});

describe('replyProblems', () => {
  const ok = { actions: [{ type: 'goal' }], dropped: 0, blocked: [], calendarBlocked: 0, notes: [], noteCodes: [] };

  it('is nothing for a plain answer, and for a block that all went through', () => {
    expect(replyProblems({ hadBlock: false, rawActions: null, normalized: null })).toEqual([]);
    expect(replyProblems({ hadBlock: true, rawActions: [{ type: 'goal' }], normalized: ok })).toEqual([]);
  });

  it('says when there was a block the app could not read', () => {
    expect(replyProblems({ hadBlock: true, rawActions: null, normalized: null })).toEqual(['block_unreadable']);
  });

  it('does not call a block that only asked to open a screen unusable, since a screen to open is something to show', () => {
    const onlyOpens = { ...ok, actions: [], opens: [{ label: 'Open Calendar', route: '/calendar' }] };
    expect(replyProblems({ hadBlock: true, rawActions: [{ type: 'open_screen', screen: 'calendar' }], normalized: onlyOpens })).toEqual([]);
    expect(replyProblems({ hadBlock: true, rawActions: [{ type: 'goal' }], normalized: { ...ok, actions: [], opens: [] } })).toEqual(['nothing_valid']);
    expect(replyProblems({ hadBlock: true, rawActions: [{ type: 'goal' }], normalized: { ...ok, actions: [] } })).toEqual(['nothing_valid']);
  });

  it('says when a block was read and nothing in it was usable', () => {
    expect(replyProblems({ hadBlock: true, rawActions: [{ type: 'goal' }], normalized: { ...ok, actions: [] } })).toEqual(['nothing_valid']);
  });

  it('does not add "nothing_valid" when there is already a better reason', () => {
    expect(replyProblems({ hadBlock: true, rawActions: [{}], normalized: { ...ok, actions: [], dropped: 1 } })).toEqual(['items_dropped']);
    expect(replyProblems({ hadBlock: true, rawActions: [{}], normalized: { ...ok, actions: [], calendarBlocked: 1 } })).toEqual(['calendar_off']);
  });

  it('names what was dropped, blocked for food rules, or asked of a calendar that is off', () => {
    const all = replyProblems({
      hadBlock: true,
      rawActions: [{}, {}],
      normalized: { ...ok, dropped: 2, blocked: [{ meal: 'x' }], calendarBlocked: 1 },
    });
    expect(all).toEqual(['calendar_off', 'food_conflict', 'items_dropped']);
  });

  it('passes the program codes through, each once', () => {
    const codes = replyProblems({
      hadBlock: true,
      rawActions: [{}],
      normalized: { ...ok, actions: [], dropped: 1, noteCodes: ['program_days_count', 'program_days_count', 'program_unknown'] },
    });
    expect(codes).toEqual(['program_days_count', 'program_unknown', 'items_dropped']);
  });

  it('carries only short codes, never a note or anything the person or the model wrote', () => {
    const codes = replyProblems({
      hadBlock: true,
      rawActions: [{}],
      normalized: { ...ok, actions: [], dropped: 1, notes: ['I could not put "Push Pull" on Mon and Tue'], noteCodes: ['program_days_count'] },
    });
    codes.forEach((c) => expect(c).toMatch(/^[a-z_]+$/));
  });

  it('copes with a result that has no lists in it', () => {
    expect(replyProblems({ hadBlock: false, rawActions: [{}], normalized: { actions: [], dropped: 0, calendarBlocked: 0 } })).toEqual(['nothing_valid']);
  });
});

describe('from a real reply to the codes', () => {
  const user = { uid: 'u1' };
  const run = (reply, extra = {}) => {
    const rawActions = extractCoachAction(reply).actions;
    const normalized = rawActions ? normalizeActions(rawActions, { user, calendar: true, ...extra }) : null;
    return replyProblems({ hadBlock: hasActionBlock(reply), rawActions, normalized });
  };

  it('a block that is not JSON', () => {
    expect(run('Sure.\n<zown_action>{not json</zown_action>')).toEqual(['block_unreadable']);
  });

  it('a goal with nothing in it is dropped', () => {
    expect(run('Sure.\n<zown_action>{"type":"goal","goals":[{"title":"","target":0}]}</zown_action>')).toEqual(['items_dropped']);
  });

  it('an action of a kind the app does not have is nothing it can use', () => {
    expect(run('Sure.\n<zown_action>{"type":"delete_everything"}</zown_action>')).toEqual(['nothing_valid']);
  });

  it('a program on the wrong number of days', () => {
    const reply = 'Done.\n<zown_action>{"type":"schedule_program","programId":"push-pull-legs","weekdays":["Mon","Tue"]}</zown_action>';
    const codes = run(reply, { completedWorkouts: [], calendarEvents: [] });
    expect(codes).toContain('program_days_count');
  });

  it('a program that does not exist', () => {
    const reply = 'Done.\n<zown_action>{"type":"schedule_program","programId":"made-up","weekdays":["Mon","Wed","Fri"]}</zown_action>';
    expect(run(reply, { completedWorkouts: [], calendarEvents: [] })).toContain('program_unknown');
  });

  it('a good reply has none', () => {
    expect(run('Here you go.\n<zown_action>{"type":"goal","goals":[{"title":"Run 5k","target":5,"unit":"km"}]}</zown_action>')).toEqual([]);
    expect(run('Eat more protein.')).toEqual([]);
  });
});

describe('hasActionBlock', () => {
  it('sees a block whether or not it can be read', () => {
    expect(hasActionBlock('x <zown_action>{"type":"goal"}</zown_action>')).toBe(true);
    expect(hasActionBlock('x <zown_action>garbage</zown_action>')).toBe(true);
  });

  it('is false for text with no block, and for something that is not text', () => {
    expect(hasActionBlock('just advice')).toBe(false);
    expect(hasActionBlock('')).toBe(false);
    expect(hasActionBlock(null)).toBe(false);
    expect(hasActionBlock(undefined)).toBe(false);
    expect(hasActionBlock({})).toBe(false);
  });
});
