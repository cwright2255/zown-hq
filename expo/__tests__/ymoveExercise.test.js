// The lookup behind getYmoveExercise (functions/src/ymoveExercise.js): which exercise of YMove's list is the one the workout screen asked for, and what is
// sent back for it. Nothing here reaches YMove: the answers are written out in the shapes YMove documents (a list of { id, title, equipment, thumbnailUrl... },
// one exercise with videos[{ videoUrl, thumbnailUrl, orientation, isPrimary }]), so what these tests prove is the matching and the handling of an answer,
// not what YMove really says. The check against the real API is docs/DEVICE_CHECKS.md, "Exercise videos from YMove".
import {
  YMOVE_BASE_URL, RESULTS_ASKED_FOR, TIMEOUT_MS, wordsOf, matchScore, pickExercise, shapeExercise, searchYmoveExercises, findYmoveExercise, lookupYmoveExercise,
} from '../functions/src/ymoveExercise';

const KEY = 'ym_test_key_0123456789';
const ex = (id, title, equipment = 'barbell', extra = {}) => ({ id, title, slug: title.toLowerCase().replace(/\W+/g, '-'), muscleGroup: 'chest', equipment, thumbnailUrl: `https://img.example.com/${id}.jpg`, ...extra });
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('the words of a name', () => {
  it('ignore case, punctuation, hyphens and plurals, and read "body weight" as one word', () => {
    expect(wordsOf('Push-Ups')).toEqual(['push', 'up']);
    expect(wordsOf('push up')).toEqual(['push', 'up']);
    expect(wordsOf('  Barbell  Bench Press ')).toEqual(['barbell', 'bench', 'press']);
    expect(wordsOf('Body Weight Squats')).toEqual(['bodyweight', 'squat']);
    expect(wordsOf('body_weight')).toEqual(['bodyweight']);
    expect(wordsOf('Dumbbell Lunges (alternating)')).toEqual(['dumbbell', 'lunge', 'alternating']);
  });

  it('keep "press" and "glutes" apart from their plural rule: only a trailing s on a word longer than two letters goes, never "ss"', () => {
    expect(wordsOf('Leg Press')).toEqual(['leg', 'press']);
    expect(wordsOf('Glute Bridges')).toEqual(['glute', 'bridge']);
    expect(wordsOf('Abs')).toEqual(['ab']);
    expect(wordsOf('Gluteus Medius Clam')).toEqual(['gluteus', 'medius', 'clam']);
    expect(wordsOf('Os Is')).toEqual(['os', 'is']);
  });

  it('drop little words and read nothing as nothing', () => {
    expect(wordsOf('Curl with a Band')).toEqual(['curl', 'band']);
    expect(wordsOf('')).toEqual([]);
    expect(wordsOf(null)).toEqual([]);
    expect(wordsOf(undefined)).toEqual([]);
  });
});

describe('which exercise is the one asked for', () => {
  it.each([
    ['the same name', 'Barbell Bench Press', ex(1, 'Barbell Bench Press'), 3],
    ['the same words in other spelling', 'Push-Ups', ex(1, 'Push-up', 'bodyweight'), 3],
    ['other case and punctuation', 'lat pulldown', ex(1, 'Lat Pulldown', 'cable'), 3],
    ['equipment left out of the title but listed, bodyweight', 'Bodyweight Squat', ex(1, 'Squat', 'body weight'), 2],
    ['equipment left out of the title but listed, dumbbell', 'Dumbbell Curl', ex(1, 'Curl', 'dumbbell'), 2],
    ['equipment in the list as a list', 'Barbell Bench Press', ex(1, 'Bench Press', ['barbell', 'bench']), 2],
    ['a name with no equipment, a title that says bodyweight', 'Push-Up', ex(1, 'Bodyweight Push-Up', 'bodyweight'), 2],
    ['"machine" left out of the title, listed as the equipment', 'Machine Chest Press', ex(1, 'Chest Press', 'machine'), 2],
    ['a word that changes the exercise, on both sides, with the equipment only listed', 'Incline Dumbbell Press', ex(1, 'Incline Press', 'dumbbell'), 2],
  ])('%s is a match (%s)', (_name, query, candidate, score) => {
    expect(matchScore(query, candidate)).toBe(score);
  });

  it.each([
    ['other equipment', 'Dumbbell Bench Press', ex(1, 'Barbell Bench Press')],
    ['other equipment, said in the list', 'Dumbbell Curl', ex(1, 'Curl', 'barbell')],
    ['equipment asked for and not told', 'Dumbbell Curl', ex(1, 'Curl', undefined)],
    ['equipment asked for and the list is empty', 'Dumbbell Curl', ex(1, 'Curl', [])],
    ['equipment found that was not asked for', 'Squat', ex(1, 'Barbell Squat')],
    ['a word that changes the exercise (assisted)', 'Pull-Up', ex(1, 'Assisted Pull-Up', 'machine')],
    ['a word that changes the exercise (goblet)', 'Squat', ex(1, 'Goblet Squat', 'kettlebell')],
    ['a word that changes the exercise (incline)', 'Barbell Bench Press', ex(1, 'Incline Barbell Bench Press')],
    ['a word that changes the exercise, the other way', 'Incline Dumbbell Press', ex(1, 'Dumbbell Press', 'dumbbell')],
    ['a part of a name (Leg Curl, Leg Press)', 'Leg Curl', ex(1, 'Leg Press', 'machine')],
    ['a part of a name (Curl alone)', 'Curl', ex(1, 'Hammer Curl', 'dumbbell')],
    ['the weighted sit-up the other source once sent for a bicep curl', 'Bicep Curl', ex(1, 'Weighted Sit-Up', 'bodyweight')],
    ['an exercise with a different name altogether', 'Overhead Press', ex(1, 'Lateral Raise', 'dumbbell')],
    ['two machines', 'Smith Machine Squat', ex(1, 'Machine Squat', 'machine')],
    ['a name that is only equipment, said twice', 'Barbell Barbell', ex(1, 'Barbell', 'barbell')],
  ])('%s is not a match', (_name, query, candidate) => {
    expect(matchScore(query, candidate)).toBe(0);
  });

  it('is no match for an empty name, an empty title or something that is not an exercise', () => {
    expect(matchScore('', ex(1, 'Squat'))).toBe(0);
    expect(matchScore('Squat', ex(1, ''))).toBe(0);
    expect(matchScore('Squat', null)).toBe(0);
    expect(matchScore('Squat', {})).toBe(0);
  });

  it('is picked from the list: the best match, the first of two that are as good, none when nothing matches', () => {
    const list = [ex(1, 'Bench Press', 'barbell'), ex(2, 'Barbell Bench Press'), ex(3, 'Barbell Bench Press')];
    expect(pickExercise('Barbell Bench Press', list).id).toBe(2);
    expect(pickExercise('Barbell Bench Press', [ex(1, 'Bench Press', 'barbell'), ex(4, 'Bench Press', 'barbell')]).id).toBe(1);
    expect(pickExercise('Barbell Bench Press', [ex(5, 'Incline Barbell Bench Press'), ex(6, 'Dumbbell Bench Press', 'dumbbell')])).toBeNull();
    expect(pickExercise('Barbell Bench Press', [])).toBeNull();
    expect(pickExercise('Barbell Bench Press', undefined)).toBeNull();
    expect(pickExercise('Barbell Bench Press', 'nope')).toBeNull();
  });

  it('is never an entry without an id, since there would be nothing to fetch', () => {
    expect(pickExercise('Squat', [{ title: 'Squat' }, { id: null, title: 'Squat' }, null, 'x'])).toBeNull();
    expect(pickExercise('Squat', [{ title: 'Squat' }, ex(0, 'Squat', 'bodyweight')]).id).toBe(0);
  });
});

describe('what is sent for an exercise', () => {
  const full = {
    id: 'ex-7', title: 'Barbell Bench Press', thumbnailUrl: 'https://img.example.com/7.jpg', videoUrl: 'https://cdn.example.com/7-top.mp4',
    videos: [
      { videoUrl: 'https://cdn.example.com/7-side.mp4', thumbnailUrl: 'https://img.example.com/7-side.jpg', orientation: 'landscape', isPrimary: false },
      { videoUrl: 'https://cdn.example.com/7-main.mp4', thumbnailUrl: 'https://img.example.com/7-main.jpg', orientation: 'portrait', isPrimary: true },
    ],
    instructions: ['Lie on the bench.'], importantPoints: ['Keep your feet down.'], secondaryMuscles: ['triceps'],
  };

  it('is the main video and its picture, with the id and the name and nothing else of the exercise', () => {
    expect(shapeExercise(full)).toEqual({ id: 'ex-7', title: 'Barbell Bench Press', videoUrl: 'https://cdn.example.com/7-main.mp4', imageUrl: 'https://img.example.com/7-main.jpg' });
  });

  it('is the first video when none is marked as the main one, and the exercise\'s own videoUrl when it has no list', () => {
    expect(shapeExercise({ ...full, videos: [{ videoUrl: 'https://cdn.example.com/a.mp4' }, { videoUrl: 'https://cdn.example.com/b.mp4' }] }))
      .toMatchObject({ videoUrl: 'https://cdn.example.com/a.mp4', imageUrl: 'https://img.example.com/7.jpg' });
    expect(shapeExercise({ id: 3, title: 'Squat', videoUrl: 'https://cdn.example.com/s.mp4', thumbnailUrl: 'https://img.example.com/s.jpg' }))
      .toEqual({ id: '3', title: 'Squat', videoUrl: 'https://cdn.example.com/s.mp4', imageUrl: 'https://img.example.com/s.jpg' });
  });

  it('skips a video in the list that has no usable address, and an address that is not https', () => {
    expect(shapeExercise({ ...full, videos: [{ videoUrl: 'http://cdn.example.com/x.mp4', isPrimary: true }, { videoUrl: '', isPrimary: true }, null, { videoUrl: 'https://cdn.example.com/ok.mp4' }] }).videoUrl)
      .toBe('https://cdn.example.com/ok.mp4');
    expect(shapeExercise({ id: 1, title: 'x', videoUrl: 'http://cdn.example.com/x.mp4', videos: [] })).toBeNull();
    expect(shapeExercise({ id: 1, title: 'x', videoUrl: 'javascript:alert(1)' })).toBeNull();
  });

  it('has no picture when none is usable, and still has the video', () => {
    expect(shapeExercise({ id: 1, title: 'x', videoUrl: 'https://cdn.example.com/x.mp4', thumbnailUrl: 'http://img.example.com/x.jpg' })).toEqual({ id: '1', title: 'x', videoUrl: 'https://cdn.example.com/x.mp4', imageUrl: null });
  });

  it('is nothing when the exercise has no video, with YMove\'s reason in the log when it gave one', () => {
    expect(shapeExercise({ id: 1, title: 'x', videos: [], videoExcludedReason: 'licensing' })).toBeNull();
    expect(console.warn).toHaveBeenCalledWith('[getYmoveExercise] no video for this exercise:', 'licensing');
    expect(shapeExercise(null)).toBeNull();
    expect(shapeExercise('x')).toBeNull();
    expect(shapeExercise({})).toBeNull();
  });
});

describe('asking YMove', () => {
  const list = (...exercises) => json({ data: exercises, pagination: { page: 1, pageSize: RESULTS_ASKED_FOR, total: exercises.length, totalPages: 1 } });
  const detail = (over = {}) => json({ data: { id: 'ex-2', title: 'Barbell Bench Press', videoUrl: 'https://cdn.example.com/2.mp4', thumbnailUrl: 'https://img.example.com/2.jpg', ...over } });

  it('searches by the name, a page of ten without their videos, with the key in the X-API-Key header and a limit on the wait', async () => {
    const fetchFn = jest.fn(async () => list(ex('ex-2', 'Barbell Bench Press')));
    await findYmoveExercise({ query: 'Barbell Bench Press & Co/1?', apiKey: KEY, fetchFn });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, options] = fetchFn.mock.calls[0];
    expect(url).toBe(`${YMOVE_BASE_URL}/exercises?search=Barbell%20Bench%20Press%20%26%20Co%2F1%3F&pageSize=10&includeVideos=false`);
    expect(RESULTS_ASKED_FOR).toBe(10);
    expect(options.headers).toEqual({ 'X-API-Key': KEY, Accept: 'application/json' });
    expect(options.signal).toBeInstanceOf(AbortSignal);
    expect(TIMEOUT_MS).toBe(8000);
  });

  it('then fetches the exercise it picked by its id, for a video that is fresh, and sends back only the video and its picture', async () => {
    const fetchFn = jest.fn(async (url) => (url.includes('search=') ? list(ex('ex-1', 'Incline Barbell Bench Press'), ex('ex-2', 'Barbell Bench Press')) : detail()));
    const result = await lookupYmoveExercise({ query: 'Barbell Bench Press', apiKey: KEY, fetchFn });
    expect(result).toEqual({ id: 'ex-2', title: 'Barbell Bench Press', videoUrl: 'https://cdn.example.com/2.mp4', imageUrl: 'https://img.example.com/2.jpg' });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(fetchFn.mock.calls[1][0]).toBe(`${YMOVE_BASE_URL}/exercises/ex-2`);
    expect(fetchFn.mock.calls[1][1].headers['X-API-Key']).toBe(KEY);
  });

  it('reads the list and the exercise whether YMove wraps them in `data` or sends them bare (the shape could not be checked from here)', async () => {
    const bare = jest.fn(async (url) => (url.includes('search=') ? json([ex('ex-2', 'Barbell Bench Press')]) : json({ id: 'ex-2', title: 'Barbell Bench Press', videoUrl: 'https://cdn.example.com/2.mp4' })));
    await expect(lookupYmoveExercise({ query: 'Barbell Bench Press', apiKey: KEY, fetchFn: bare })).resolves.toMatchObject({ id: 'ex-2', videoUrl: 'https://cdn.example.com/2.mp4' });
    const wrapped = jest.fn(async (url) => (url.includes('search=') ? list(ex('ex-2', 'Barbell Bench Press')) : detail()));
    await expect(lookupYmoveExercise({ query: 'Barbell Bench Press', apiKey: KEY, fetchFn: wrapped })).resolves.toMatchObject({ id: 'ex-2', videoUrl: 'https://cdn.example.com/2.mp4' });
  });

  it('gives the page of exercises as a list, an empty one when YMove sent something else, and null when it could not be asked', async () => {
    const page = [ex('ex-1', 'Squat')];
    await expect(searchYmoveExercises({ query: 'Squat', apiKey: KEY, fetchFn: async () => list(...page) })).resolves.toEqual(page);
    await expect(searchYmoveExercises({ query: 'Squat', apiKey: KEY, fetchFn: async () => json({ data: { id: 'ex-1' } }) })).resolves.toEqual([]);
    await expect(searchYmoveExercises({ query: 'Squat', apiKey: KEY, fetchFn: async () => json({}) })).resolves.toEqual([]);
    await expect(searchYmoveExercises({ query: 'Squat', apiKey: KEY, fetchFn: async () => json({}, 500) })).resolves.toBeNull();
  });

  it('puts an id into the address as one piece of it', async () => {
    const fetchFn = jest.fn(async (url) => (url.includes('search=') ? list(ex('a/b?c', 'Squat', 'bodyweight')) : detail()));
    await lookupYmoveExercise({ query: 'Squat', apiKey: KEY, fetchFn });
    expect(fetchFn.mock.calls[1][0]).toBe(`${YMOVE_BASE_URL}/exercises/a%2Fb%3Fc`);
  });

  it('asks only once, and fetches nothing, when no exercise of the page is the one asked for', async () => {
    const fetchFn = jest.fn(async () => list(ex('ex-1', 'Weighted Sit-Up', 'bodyweight')));
    expect(await lookupYmoveExercise({ query: 'Bicep Curl', apiKey: KEY, fetchFn })).toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the search is refused (a wrong key, a limit reached)', async () => json({ error: 'no' }, 401)],
    ['the search is slow or cut off', async () => { throw new Error('aborted'); }],
    ['the search answer is not JSON', async () => ({ ok: true, status: 200, json: async () => { throw new Error('bad json'); } })],
    ['the search answer is not a list', async () => json({ data: 'nope' })],
  ])('is nothing when %s, and nothing is thrown', async (_name, answer) => {
    const fetchFn = jest.fn(answer);
    await expect(lookupYmoveExercise({ query: 'Barbell Bench Press', apiKey: KEY, fetchFn })).resolves.toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the exercise cannot be fetched', async (url) => (url.includes('search=') ? list(ex('ex-2', 'Barbell Bench Press')) : json({}, 404))],
    ['the exercise fetch is cut off', async (url) => { if (url.includes('search=')) return list(ex('ex-2', 'Barbell Bench Press')); throw new Error('aborted'); }],
    ['the exercise has no video', async (url) => (url.includes('search=') ? list(ex('ex-2', 'Barbell Bench Press')) : detail({ videoUrl: null, videoExcludedReason: 'no clip yet' }))],
  ])('is nothing when %s', async (_name, answer) => {
    const fetchFn = jest.fn(answer);
    await expect(lookupYmoveExercise({ query: 'Barbell Bench Press', apiKey: KEY, fetchFn })).resolves.toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('says why when YMove sends no video because the plan\'s monthly limit of exercises is used up (the video keys are left out whole)', async () => {
    const fetchFn = jest.fn(async (url) => (url.includes('search=')
      ? list(ex('ex-2', 'Barbell Bench Press'))
      : json({ data: { id: 'ex-2', title: 'Barbell Bench Press', instructions: ['Lie down.'] }, _warning: { reason: 'monthly_exercise_cap', message: 'x' } })));
    await expect(lookupYmoveExercise({ query: 'Barbell Bench Press', apiKey: KEY, fetchFn })).resolves.toBeNull();
    expect(console.warn).toHaveBeenCalledWith('[getYmoveExercise] YMove sent no video:', 'monthly_exercise_cap');
  });

  it('reads YMove\'s reason for no video wherever it puts it: beside the exercise or inside it', async () => {
    const fetchFn = jest.fn(async (url) => (url.includes('search=')
      ? list(ex('ex-2', 'Barbell Bench Press'))
      : json({ data: { id: 'ex-2', title: 'Barbell Bench Press', _warning: { reason: 'monthly_exercise_cap' } } })));
    await expect(lookupYmoveExercise({ query: 'Barbell Bench Press', apiKey: KEY, fetchFn })).resolves.toBeNull();
    expect(console.warn).toHaveBeenCalledWith('[getYmoveExercise] YMove sent no video:', 'monthly_exercise_cap');
  });

  it('does not log that warning when there is a video to play, even if YMove sent one', async () => {
    const fetchFn = jest.fn(async (url) => (url.includes('search=') ? list(ex('ex-2', 'Barbell Bench Press')) : json({ data: { id: 'ex-2', title: 'x', videoUrl: 'https://cdn.example.com/2.mp4' }, _warning: { reason: 'other' } })));
    await expect(lookupYmoveExercise({ query: 'Barbell Bench Press', apiKey: KEY, fetchFn })).resolves.toMatchObject({ videoUrl: 'https://cdn.example.com/2.mp4' });
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('never logs the key, nor the name that was searched for', async () => {
    const fetchFn = jest.fn(async () => json({}, 429));
    await lookupYmoveExercise({ query: 'Barbell Bench Press', apiKey: KEY, fetchFn });
    await lookupYmoveExercise({ query: 'Barbell Bench Press', apiKey: KEY, fetchFn: async () => { throw new Error(`down: ${KEY}`); } });
    const logged = JSON.stringify([...console.warn.mock.calls, ...console.info.mock.calls]);
    expect(logged).not.toContain(KEY);
    expect(logged).not.toContain('Bench');
    expect(console.warn).toHaveBeenCalledWith('[getYmoveExercise] search failed', { status: 429 });
    expect(console.warn).toHaveBeenCalledWith('[getYmoveExercise] search could not be reached');
  });

  it('keeps nothing between two asks: the second ask for the same exercise goes to YMove again', async () => {
    const fetchFn = jest.fn(async (url) => (url.includes('search=') ? list(ex('ex-2', 'Barbell Bench Press')) : detail()));
    await lookupYmoveExercise({ query: 'Barbell Bench Press', apiKey: KEY, fetchFn });
    await lookupYmoveExercise({ query: 'Barbell Bench Press', apiKey: KEY, fetchFn });
    expect(fetchFn).toHaveBeenCalledTimes(4);
  });
});
