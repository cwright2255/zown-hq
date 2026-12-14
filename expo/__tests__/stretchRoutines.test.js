import { STRETCHES, STRETCH_ROUTINES, STRETCH_AREAS } from '../data/stretchRoutines';
import {
  FOCUS_CHOICES, PREP_SECONDS, SWITCH_SECONDS, TIME_CHOICES,
  allRoutines, areasLabel, buildTimeline, coolDownLink, holdLabel, locate, phaseLabel, routineAreas, routineById, routineMinutes, routineSeconds,
  routineStretches, routinesFor, sideLabel, spokenLine, stepStartsMs, stretchById, timelineSeconds,
} from '../lib/stretchRoutines';

const AREA_IDS = STRETCH_AREAS.map((a) => a.id);
const ids = (list) => list.map((x) => x.id);

describe('the stretches', () => {
  it('has a good number of them, each with its own id', () => {
    expect(STRETCHES.length).toBeGreaterThanOrEqual(25);
    expect(new Set(ids(STRETCHES)).size).toBe(STRETCHES.length);
  });

  it.each(STRETCHES.map((s) => [s.id, s]))('%s is complete and sane', (_id, s) => {
    expect(s.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
    expect(s.name.trim().length).toBeGreaterThan(2);
    expect(s.areas.length).toBeGreaterThanOrEqual(1);
    expect(new Set(s.areas).size).toBe(s.areas.length);
    s.areas.forEach((a) => expect(AREA_IDS).toContain(a));
    expect(['hold', 'move']).toContain(s.kind);
    expect(Number.isInteger(s.seconds)).toBe(true);
    expect(s.seconds).toBeGreaterThanOrEqual(15);
    expect(s.seconds).toBeLessThanOrEqual(60);
    expect(typeof s.perSide).toBe('boolean');
    expect(s.cue).toMatch(/\.$/);
    expect(s.cue.length).toBeLessThanOrEqual(70);
    expect(s.how.length).toBeGreaterThanOrEqual(2);
    expect(s.how.length).toBeLessThanOrEqual(4);
    s.how.forEach((line) => {
      expect(line).toMatch(/\.$/);
      expect(line.length).toBeLessThanOrEqual(130);
    });
  });

  it('has no two with the same name', () => {
    expect(new Set(STRETCHES.map((s) => s.name.toLowerCase())).size).toBe(STRETCHES.length);
  });

  it('promises no cure, fix or result, and does not push into pain', () => {
    const words = STRETCHES.concat(STRETCH_ROUTINES).map((x) => JSON.stringify(x)).join(' ');
    expect(words).not.toMatch(/\b(cure|cures|heal|heals|fix|fixes|treat|treats|therapy|guarantee|prevent|prevents)\b/i);
    expect(words).not.toMatch(/no pain, no gain|push through/i);
  });

  it('keeps the text plain: no characters that need an unusual font, and no emoji', () => {
    const text = JSON.stringify([STRETCHES, STRETCH_ROUTINES]);
    expect(text).not.toMatch(/[\u{1F300}-\u{1FAFF}☀-➿]/u);
    expect(text).not.toMatch(/️/);
  });

  it('uses each area at least once', () => {
    AREA_IDS.forEach((a) => expect(STRETCHES.some((s) => s.areas.includes(a))).toBe(true));
  });

  it('keeps moving drills short and holds long enough to count', () => {
    STRETCHES.filter((s) => s.kind === 'move').forEach((s) => expect(s.seconds).toBeLessThanOrEqual(40));
    STRETCHES.filter((s) => s.kind === 'hold').forEach((s) => expect(s.seconds).toBeGreaterThanOrEqual(20));
  });
});

describe('the routines', () => {
  it('has a good number of them, each with its own id and title', () => {
    expect(STRETCH_ROUTINES.length).toBeGreaterThanOrEqual(8);
    expect(new Set(ids(STRETCH_ROUTINES)).size).toBe(STRETCH_ROUTINES.length);
    expect(new Set(STRETCH_ROUTINES.map((r) => r.title.toLowerCase())).size).toBe(STRETCH_ROUTINES.length);
  });

  it.each(STRETCH_ROUTINES.map((r) => [r.id, r]))('%s is complete and only names stretches that exist', (_id, r) => {
    expect(r.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(r.title.trim().length).toBeGreaterThan(2);
    expect(r.description).toMatch(/\.$/);
    expect(r.description.length).toBeLessThanOrEqual(200);
    expect(r.stretches.length).toBeGreaterThanOrEqual(4);
    expect(new Set(r.stretches).size).toBe(r.stretches.length);
    r.stretches.forEach((id) => expect(stretchById(id)).toBeDefined());
    expect(routineStretches(r)).toHaveLength(r.stretches.length);
    expect(routineMinutes(r)).toBeGreaterThanOrEqual(2);
    expect(routineMinutes(r)).toBeLessThanOrEqual(20);
  });

  it('uses every stretch in at least one routine, so none is dead weight', () => {
    const used = new Set(STRETCH_ROUTINES.flatMap((r) => r.stretches));
    expect(STRETCHES.filter((s) => !used.has(s.id)).map((s) => s.id)).toEqual([]);
  });

  it('has a routine for after a run, before a run, and for sitting at a desk', () => {
    ['after-a-run', 'before-a-run', 'desk-reset'].forEach((id) => expect(routineById(id)).toBeDefined());
  });

  it('keeps the warm-up to movement and the cool-down to holds', () => {
    expect(routineStretches(routineById('before-a-run')).every((s) => s.kind === 'move')).toBe(true);
    expect(routineStretches(routineById('after-a-run')).every((s) => s.kind === 'hold')).toBe(true);
  });

  it('says to see a clinician on the page for the back, and nowhere promises relief', () => {
    expect(routineById('lower-back-ease').description).toMatch(/clinician/i);
  });
});

describe('finding and describing', () => {
  it('finds a stretch or a routine by its id, and nothing for an id that is not there', () => {
    expect(stretchById('cat-cow').name).toBe('Cat–Cow');
    expect(stretchById('nope')).toBeUndefined();
    expect(routineById('after-a-run').title).toBe('After a Run');
    expect(routineById('nope')).toBeUndefined();
    expect(allRoutines()).toBe(STRETCH_ROUTINES);
  });

  it('lists a routine\'s stretches in order, leaves out an id that is not one, and copes with bad input', () => {
    expect(ids(routineStretches({ stretches: ['cat-cow', 'nope', 'childs-pose'] }))).toEqual(['cat-cow', 'childs-pose']);
    expect(routineStretches(null)).toEqual([]);
    expect(routineStretches({})).toEqual([]);
  });

  it('gives a routine\'s areas in the order the areas are listed, each once', () => {
    expect(routineAreas({ stretches: ['doorway-chest', 'calf-wall', 'calf-wall', 'cat-cow'] })).toEqual(['legs', 'back', 'upper']);
    expect(routineAreas(null)).toEqual([]);
  });

  it('says where a routine works in words', () => {
    expect(areasLabel({ stretches: ['calf-wall'] })).toBe('Legs');
    expect(areasLabel({ stretches: ['calf-wall', 'cat-cow'] })).toBe('Legs and back');
    expect(areasLabel({ stretches: ['calf-wall', 'butterfly', 'cat-cow'] })).toBe('Legs, hips and back');
    expect(areasLabel({ stretches: ['calf-wall', 'butterfly', 'cat-cow', 'neck-side'] })).toBe('Full body');
    expect(areasLabel({ stretches: [] })).toBe('');
  });

  it('says how long a stretch lasts', () => {
    expect(holdLabel(stretchById('calf-wall'))).toBe('30 sec each side');
    expect(holdLabel(stretchById('childs-pose'))).toBe('40 sec');
    expect(holdLabel(undefined)).toBe('');
  });
});

describe('the timed steps of a routine', () => {
  const routine = { stretches: ['childs-pose', 'calf-wall', 'cat-cow'] };

  it('gives each stretch a get-into-position step, then the stretch, with a switch between two sides', () => {
    const steps = buildTimeline(routine);
    expect(steps.map((s) => `${s.stretchId}:${s.phase}${s.side ? `:${s.side}` : ''}`)).toEqual([
      'childs-pose:prep', 'childs-pose:work',
      'calf-wall:prep:left', 'calf-wall:work:left', 'calf-wall:switch:right', 'calf-wall:work:right',
      'cat-cow:prep', 'cat-cow:work',
    ]);
  });

  it('gives the steps the right lengths', () => {
    const steps = buildTimeline(routine);
    expect(steps.map((s) => s.seconds)).toEqual([PREP_SECONDS, 40, PREP_SECONDS, 30, SWITCH_SECONDS, 30, PREP_SECONDS, 40]);
    expect(timelineSeconds(steps)).toBe(3 * PREP_SECONDS + 40 + 30 + SWITCH_SECONDS + 30 + 40);
    expect(routineSeconds(routine)).toBe(timelineSeconds(steps));
  });

  it('gives every step its own key, the name and the instructions, and where it is in the routine', () => {
    const steps = buildTimeline(routine);
    expect(new Set(steps.map((s) => s.key)).size).toBe(steps.length);
    steps.forEach((s) => {
      expect(s.name).toBe(stretchById(s.stretchId).name);
      expect(s.how).toBe(stretchById(s.stretchId).how);
      expect(s.stretchCount).toBe(3);
    });
    expect(steps.map((s) => s.stretchIndex)).toEqual([0, 0, 1, 1, 1, 1, 2, 2]);
  });

  it('does both sides for exactly the stretches that are done on both sides', () => {
    STRETCH_ROUTINES.forEach((r) => {
      const steps = buildTimeline(r);
      routineStretches(r).forEach((s) => {
        const mine = steps.filter((step) => step.stretchId === s.id);
        expect(mine.filter((m) => m.phase === 'work')).toHaveLength(s.perSide ? 2 : 1);
        expect(mine.filter((m) => m.phase === 'switch')).toHaveLength(s.perSide ? 1 : 0);
        expect(mine.filter((m) => m.phase === 'prep')).toHaveLength(1);
        expect(mine[0].phase).toBe('prep');
      });
    });
  });

  it('is empty for no routine', () => {
    expect(buildTimeline(null)).toEqual([]);
    expect(buildTimeline({ stretches: [] })).toEqual([]);
    expect(timelineSeconds(undefined)).toBe(0);
    expect(routineMinutes({ stretches: [] })).toBe(0);
  });

  it('counts the time to get into position and to change sides in the minutes', () => {
    const r = { stretches: ['childs-pose'] };
    expect(routineSeconds(r)).toBe(PREP_SECONDS + 40);
    expect(routineMinutes(r)).toBe(1);
    expect(routineMinutes({ stretches: ['childs-pose', 'childs-pose', 'childs-pose'] })).toBe(Math.round((3 * (PREP_SECONDS + 40)) / 60));
  });
});

describe('locate: which step a moment falls in', () => {
  const steps = buildTimeline({ stretches: ['childs-pose', 'calf-wall'] });
  const starts = stepStartsMs(steps);

  it('gives the start of each step', () => {
    expect(starts[0]).toBe(0);
    expect(starts[1]).toBe(PREP_SECONDS * 1000);
    expect(starts[2]).toBe((PREP_SECONDS + 40) * 1000);
    expect(starts).toHaveLength(steps.length);
    for (let i = 1; i < starts.length; i += 1) expect(starts[i]).toBe(starts[i - 1] + steps[i - 1].seconds * 1000);
  });

  it('finds the step, how far into it and how much is left', () => {
    expect(locate(steps, 0)).toEqual({ index: 0, intoMs: 0, remainingMs: 6000, done: false });
    expect(locate(steps, 2500)).toEqual({ index: 0, intoMs: 2500, remainingMs: 3500, done: false });
    expect(locate(steps, 5999)).toMatchObject({ index: 0, remainingMs: 1 });
    expect(locate(steps, 6000)).toEqual({ index: 1, intoMs: 0, remainingMs: 40000, done: false });
    expect(locate(steps, 20000)).toEqual({ index: 1, intoMs: 14000, remainingMs: 26000, done: false });
  });

  it('puts every start in its own step, and one millisecond before it in the step before', () => {
    starts.forEach((start, i) => {
      expect(locate(steps, start).index).toBe(i);
      if (i > 0) expect(locate(steps, start - 1).index).toBe(i - 1);
    });
  });

  it('is done at the very end and after it, with nothing left', () => {
    const total = timelineSeconds(steps) * 1000;
    expect(locate(steps, total - 1)).toMatchObject({ index: steps.length - 1, done: false, remainingMs: 1 });
    expect(locate(steps, total)).toEqual({ index: steps.length, intoMs: 0, remainingMs: 0, done: true });
    expect(locate(steps, total * 10).done).toBe(true);
  });

  it('treats a time before the start, or one that is not a number, as the start', () => {
    expect(locate(steps, -500).index).toBe(0);
    expect(locate(steps, NaN).index).toBe(0);
    expect(locate(steps, undefined).index).toBe(0);
  });

  it('is done at once for no steps', () => {
    expect(locate([], 0)).toEqual({ index: 0, intoMs: 0, remainingMs: 0, done: true });
    expect(locate(undefined, 100).done).toBe(true);
  });
});

describe('what is said and shown for a step', () => {
  const steps = buildTimeline({ stretches: ['childs-pose', 'calf-wall', 'cat-cow'] });
  const at = (key) => steps.find((s) => s.key === key);

  it('says get ready for the first stretch and up next for the rest', () => {
    expect(phaseLabel(at('childs-pose-prep'))).toBe('Get ready');
    expect(phaseLabel(at('calf-wall-prep'))).toBe('Up next');
    expect(spokenLine(at('childs-pose-prep'))).toBe('Get ready. Child’s Pose. Sit back toward your heels and rest.');
    expect(spokenLine(at('calf-wall-prep'))).toBe('Up next. Calf Stretch at a Wall. Left side first. Back heel down, press your hips toward the wall.');
  });

  it('says hold for a hold and move for a movement, with the side when there is one', () => {
    expect(phaseLabel(at('childs-pose-work'))).toBe('Hold');
    expect(phaseLabel(at('cat-cow-work'))).toBe('Move');
    expect(spokenLine(at('childs-pose-work'))).toBe('Hold.');
    expect(spokenLine(at('cat-cow-work'))).toBe('Move slowly.');
    expect(spokenLine(at('calf-wall-left'))).toBe('Left side. Hold.');
    expect(spokenLine(at('calf-wall-right'))).toBe('Right side. Hold.');
  });

  it('says to switch sides', () => {
    expect(phaseLabel(at('calf-wall-switch'))).toBe('Switch sides');
    expect(spokenLine(at('calf-wall-switch'))).toBe('Switch sides.');
  });

  it('names the side for a step on one side and nothing for the rest', () => {
    expect(sideLabel(at('calf-wall-left'))).toBe('Left side');
    expect(sideLabel(at('calf-wall-right'))).toBe('Right side');
    expect(sideLabel(at('calf-wall-switch'))).toBe('Right side');
    expect(sideLabel(at('childs-pose-work'))).toBe('');
    expect(sideLabel(undefined)).toBe('');
  });

  it('says nothing for no step', () => {
    expect(spokenLine(undefined)).toBe('');
    expect(phaseLabel(undefined)).toBe('');
  });
});

describe('choosing by focus and length', () => {
  it('shows every routine for All and Any length, and for choices it does not know', () => {
    expect(routinesFor()).toHaveLength(STRETCH_ROUTINES.length);
    expect(routinesFor({ focus: 'all', time: 'any' })).toHaveLength(STRETCH_ROUTINES.length);
    expect(routinesFor({ focus: 'nonsense', time: 'nonsense' })).toHaveLength(STRETCH_ROUTINES.length);
  });

  it('gives something for every focus choice, so no chip opens on nothing', () => {
    FOCUS_CHOICES.forEach((f) => expect(routinesFor({ focus: f.id }).length).toBeGreaterThan(0));
  });

  it('gives something for every length choice', () => {
    TIME_CHOICES.forEach((t) => expect(routinesFor({ time: t.id }).length).toBeGreaterThan(0));
  });

  it('keeps only the routines that include the area chosen', () => {
    AREA_IDS.forEach((a) => {
      const found = routinesFor({ focus: a });
      found.forEach((r) => expect(routineAreas(r)).toContain(a));
      const left = STRETCH_ROUTINES.filter((r) => !found.includes(r));
      left.forEach((r) => expect(routineAreas(r)).not.toContain(a));
    });
  });

  it('keeps only the routines that work every area for Full body', () => {
    const found = routinesFor({ focus: 'full' });
    expect(found.length).toBeGreaterThan(0);
    found.forEach((r) => expect(routineAreas(r)).toEqual(AREA_IDS));
  });

  it('keeps only the routines of the length chosen, and the three lengths cover every routine exactly once', () => {
    const short = routinesFor({ time: 'short' });
    const medium = routinesFor({ time: 'medium' });
    const long = routinesFor({ time: 'long' });
    short.forEach((r) => expect(routineMinutes(r)).toBeLessThanOrEqual(5));
    medium.forEach((r) => { expect(routineMinutes(r)).toBeGreaterThanOrEqual(6); expect(routineMinutes(r)).toBeLessThanOrEqual(10); });
    long.forEach((r) => expect(routineMinutes(r)).toBeGreaterThanOrEqual(11));
    expect(short.length + medium.length + long.length).toBe(STRETCH_ROUTINES.length);
  });

  it('combines the two', () => {
    const both = routinesFor({ focus: 'hips', time: 'medium' });
    expect(both.length).toBeGreaterThan(0);
    both.forEach((r) => {
      expect(routineAreas(r)).toContain('hips');
      expect(routineMinutes(r)).toBeGreaterThanOrEqual(6);
      expect(routineMinutes(r)).toBeLessThanOrEqual(10);
    });
    expect(both.length).toBeLessThanOrEqual(routinesFor({ focus: 'hips' }).length);
    expect(both.length).toBeLessThanOrEqual(routinesFor({ time: 'medium' }).length);
  });

  it('can come up empty for a mix that matches nothing, and says so with an empty list', () => {
    const none = routinesFor({ focus: 'full', time: 'short' });
    none.forEach((r) => expect(routineAreas(r)).toEqual(AREA_IDS));
    expect(Array.isArray(none)).toBe(true);
  });

  it('keeps the order the routines are listed in', () => {
    const order = ids(STRETCH_ROUTINES);
    const found = ids(routinesFor({ focus: 'legs' }));
    expect(found).toEqual(order.filter((id) => found.includes(id)));
  });
});

describe('the stretch button on the finished screen', () => {
  it('opens the routine for tired legs after a run or a hike, and the list after a workout', () => {
    expect(coolDownLink('run')).toEqual({ route: '/workout/stretch/after-a-run', label: 'Stretch after your run' });
    expect(coolDownLink('hike')).toEqual({ route: '/workout/stretch/after-leg-day', label: 'Stretch your legs' });
    expect(coolDownLink('workout')).toEqual({ route: '/workout/stretch', label: 'Cool down with a stretch' });
    expect(coolDownLink(undefined).route).toBe('/workout/stretch');
    expect(coolDownLink('anything else').route).toBe('/workout/stretch');
  });

  it('only ever points at a routine that exists', () => {
    ['run', 'hike', 'workout'].forEach((type) => {
      const { route } = coolDownLink(type);
      const id = route.replace('/workout/stretch', '').replace(/^\//, '');
      if (id) expect(routineById(id)).toBeDefined();
    });
  });
});
