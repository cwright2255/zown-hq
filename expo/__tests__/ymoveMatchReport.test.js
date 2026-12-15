// The YMove match check (functions/scripts/ymoveMatch.js): the parts that need no network, in functions/scripts/ymoveMatchReport.js. It answers, before the app
// is updated, how many of the exercises the app shows YMove has under a name the lookup accepts.
import { collectNames, matchAll, formatReport } from '../functions/scripts/ymoveMatchReport';

const item = (title, equipment = 'barbell') => ({ id: title, title, equipment });

describe('the exercise names the app asks about', () => {
  it('are the library\'s, then the programs\', then the community workouts\', each once, not counting case or spaces', () => {
    const names = collectNames({
      library: [{ name: 'Push-Up' }, { name: 'Barbell Bench Press' }],
      programs: [{ weeks: [{ days: [{ exercises: [{ name: 'push-up ' }, { name: 'Bent-Over Row' }] }, { exercises: [{ name: 'Bent-Over Row' }] }] }, { days: [{ exercises: [{ name: 'Plank' }] }] }] }],
      community: [{ exercises: [{ name: 'Plank' }, { name: 'Burpee' }] }],
    });
    expect(names).toEqual(['Push-Up', 'Barbell Bench Press', 'Bent-Over Row', 'Plank', 'Burpee']);
  });

  it('leave out what is not a name, and read empty data as no names', () => {
    expect(collectNames({ library: [{ name: '' }, { name: 5 }, null, {}], programs: [{}, { weeks: [{}] }], community: [{ exercises: [null] }] })).toEqual([]);
    expect(collectNames()).toEqual([]);
    expect(collectNames({})).toEqual([]);
  });

  it('are, for the real data files, a few hundred names that include the library\'s all', async () => {
    const { EXERCISE_LIBRARY } = require('../data/exerciseLibrary');
    const { WORKOUT_PROGRAMS } = require('../data/workoutPrograms');
    const { COMMUNITY_WORKOUTS } = require('../data/communityWorkouts');
    const names = collectNames({ library: EXERCISE_LIBRARY, programs: WORKOUT_PROGRAMS, community: COMMUNITY_WORKOUTS });
    expect(names.length).toBeGreaterThanOrEqual(EXERCISE_LIBRARY.length);
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(names.length);
    EXERCISE_LIBRARY.forEach((e) => expect(names).toContain(e.name));
  });
});

describe('matching every name', () => {
  const answers = {
    'Push-Up': [item('Push-up', 'bodyweight')],
    'Barbell Squat': [item('Goblet Squat', 'kettlebell'), item('Squat', 'barbell')],
    'Dumbbell Curl': [item('Hammer Curl', 'dumbbell'), item('Barbell Curl'), item('Preacher Curl', 'ez bar'), item('Concentration Curl', 'dumbbell')],
    Nothing: [],
  };
  const search = jest.fn(async (name) => answers[name] ?? []);
  beforeEach(() => search.mockClear());

  it('says for each whether YMove has it under the same name, by the looser rule, or not (with what YMove sent first)', async () => {
    const results = await matchAll({ names: ['Push-Up', 'Barbell Squat', 'Dumbbell Curl', 'Nothing'], search });
    expect(results).toEqual([
      { name: 'Push-Up', status: 'exact', title: 'Push-up' },
      { name: 'Barbell Squat', status: 'looser', title: 'Squat' },
      { name: 'Dumbbell Curl', status: 'miss', nearest: ['Hammer Curl', 'Barbell Curl', 'Preacher Curl'] },
      { name: 'Nothing', status: 'miss', nearest: [] },
    ]);
  });

  it('keeps the results in the order of the names, whichever answer comes first, and asks each name once', async () => {
    const slow = jest.fn((name) => new Promise((resolve) => setTimeout(() => resolve([item(name)]), name === 'A' ? 30 : 1)));
    const results = await matchAll({ names: ['A', 'B', 'C', 'D'], search: slow, concurrency: 2 });
    expect(results.map((r) => r.name)).toEqual(['A', 'B', 'C', 'D']);
    expect(slow).toHaveBeenCalledTimes(4);
  });

  it('asks no more than `concurrency` names at the same time', async () => {
    let running = 0;
    let most = 0;
    const search2 = async () => { running += 1; most = Math.max(most, running); await new Promise((r) => setTimeout(r, 2)); running -= 1; return []; };
    await matchAll({ names: Array.from({ length: 12 }, (_, i) => `N${i}`), search: search2, concurrency: 3 });
    expect(most).toBe(3);
  });

  it('counts a name YMove could not be asked about as not asked, not as a miss', async () => {
    const results = await matchAll({ names: ['Push-Up', 'Plank', 'Row'], search: async (n) => (n === 'Plank' ? null : answers[n] ?? []), concurrency: 1 });
    expect(results.map((r) => r.status)).toEqual(['exact', 'not-asked', 'miss']);
  });

  it('gives up after several failures in a row, since a wrong key or a limit reached fails every name the same way, and says the rest were not asked', async () => {
    const failing = jest.fn(async () => null);
    const names = Array.from({ length: 30 }, (_, i) => `Name ${i}`);
    const results = await matchAll({ names, search: failing, concurrency: 1, giveUpAfter: 5 });
    expect(failing).toHaveBeenCalledTimes(5);
    expect(results).toHaveLength(30);
    expect(results.every((r) => r.status === 'not-asked')).toBe(true);
  });

  it('does not give up when the failures are not in a row', async () => {
    let n = 0;
    const flaky = jest.fn(async () => { n += 1; return n % 2 === 0 ? null : [item('Squat')]; });
    const results = await matchAll({ names: Array.from({ length: 12 }, (_, i) => `Squat ${i}`), search: flaky, concurrency: 1, giveUpAfter: 3 });
    expect(flaky).toHaveBeenCalledTimes(12);
    expect(results.filter((r) => r.status === 'not-asked')).toHaveLength(6);
  });
});

describe('the report', () => {
  const results = [
    { name: 'Push-Up', status: 'exact', title: 'Push-up' },
    { name: 'Plank', status: 'exact', title: 'Plank' },
    { name: 'Barbell Squat', status: 'looser', title: 'Squat' },
    { name: 'Dumbbell Curl', status: 'miss', nearest: ['Hammer Curl', 'Barbell Curl'] },
    { name: 'Nothing', status: 'miss', nearest: [] },
  ];

  it('starts with how many matched of how many were asked, as a percentage, with how they matched', () => {
    const lines = formatReport(results);
    expect(lines[0]).toBe('Matched 3 of 5 exercise names asked about (2 with the same name, 1 by the looser rule).');
    expect(lines[1]).toBe("That is 60%. The names that did not match fall back to the app's other video source.");
  });

  it('lists the looser matches to look over, and each name with no match with what YMove sent for it', () => {
    const text = formatReport(results).join('\n');
    expect(text).toContain('Matched by the looser rule');
    expect(text).toContain('  Barbell Squat  ->  Squat');
    expect(text).toContain('  Dumbbell Curl  ->  Hammer Curl | Barbell Curl');
    expect(text).toContain('  Nothing  ->  nothing');
    expect(text).not.toContain('Push-Up  ->');
  });

  it('says plainly that nothing was fetched with a video, so the monthly limit is untouched', () => {
    expect(formatReport(results).join('\n')).toContain('no video was fetched, so none of this counted toward the monthly limit of exercises');
  });

  it('says how many were not asked, and why, and counts only the names that were asked', () => {
    const lines = formatReport([{ name: 'Push-Up', status: 'exact', title: 'Push-up' }, { name: 'Plank', status: 'not-asked' }, { name: 'Row', status: 'not-asked' }]);
    expect(lines[0]).toBe('Matched 1 of 1 exercise names asked about (1 with the same name, 0 by the looser rule).');
    expect(lines[1]).toBe("That is 100%. The names that did not match fall back to the app's other video source.");
    expect(lines.join('\n')).toContain('NOT ASKED: 2 names, because YMove refused or could not be reached');
  });

  it('has no percentage and no sections for what there is none of', () => {
    const lines = formatReport([{ name: 'Plank', status: 'not-asked' }]);
    expect(lines.join('\n')).not.toContain('That is');
    expect(lines.join('\n')).not.toContain('Matched by the looser rule');
    expect(lines.join('\n')).not.toContain('No match');
    expect(formatReport([]).join('\n')).toContain('Matched 0 of 0');
  });
});
