// The lookup behind getYmoveThumbnails (functions/src/ymoveThumbnails.js): the pictures of exercises for the app's grey boxes. Nothing here reaches YMove: its
// answers are written out in the shape it documents (a list of exercises with `thumbnails` { default, square, portrait, landscape, original } and
// `thumbnailUrl`), so what is proved is which exercise is picked, what is sent back for it and how a name YMove could not be asked about is told apart from a
// name it has nothing for. The check against the real API is docs/DEVICE_CHECKS.md, "Exercise pictures from YMove".
import {
  MOST_NAMES, LONGEST_NAME, REQUESTS_AT_ONCE, thumbnailNames, shapeThumbnails, lookupYmoveThumbnails,
} from '../functions/src/ymoveThumbnails';
import { YMOVE_BASE_URL } from '../functions/src/ymoveExercise';

const KEY = 'ym_test_key_0123456789';
const THUMB = (id, crop) => `https://exercise-api.ymove.app/api/v2/thumbnail/${id}?crop=${crop}`;
// An exercise of YMove's list: its picture cut four ways, as YMove documents it.
const ex = (id, title, equipment = 'barbell', extra = {}) => ({
  id,
  title,
  equipment,
  thumbnailUrl: THUMB(id, 'default'),
  thumbnails: {
    default: THUMB(id, 'default'), square: THUMB(id, 'square'), portrait: THUMB(id, 'portrait'), landscape: THUMB(id, 'landscape'), original: `https://exercise-api.ymove.app/api/v2/thumbnail/${id}`,
  },
  ...extra,
});
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const listOf = (...items) => json({ data: items });

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('the names asked about', () => {
  it('are trimmed, each once, in the order they came', () => {
    expect(thumbnailNames(['  Plank ', 'Push-Up', 'Plank', 'Glute Bridge'])).toEqual(['Plank', 'Push-Up', 'Glute Bridge']);
  });

  it('leave out what is not text, what is empty, and a name far too long', () => {
    expect(thumbnailNames(['Plank', 42, null, '', '   ', { name: 'x' }, 'a'.repeat(LONGEST_NAME + 1)])).toEqual(['Plank']);
    expect(thumbnailNames(['a'.repeat(LONGEST_NAME)])).toEqual(['a'.repeat(LONGEST_NAME)]);
  });

  it.each([
    ['nothing', undefined],
    ['text, not a list', 'Plank'],
    ['an object', { 0: 'Plank' }],
    ['an empty list', []],
    ['a list with nothing usable in it', [42, '', '  ']],
    ['more names than one call may ask about', Array.from({ length: MOST_NAMES + 1 }, (_, i) => `Exercise ${i}`)],
  ])('are nothing for %s', (_name, raw) => {
    expect(thumbnailNames(raw)).toBeNull();
  });

  it('may be as many as the most a call asks about', () => {
    const raw = Array.from({ length: MOST_NAMES }, (_, i) => `Exercise ${i}`);
    expect(thumbnailNames(raw)).toHaveLength(MOST_NAMES);
  });
});

describe('the pictures sent for one exercise', () => {
  it('are the square, landscape and portrait cuts YMove has', () => {
    expect(shapeThumbnails(ex('a1', 'Plank', null))).toEqual({ square: THUMB('a1', 'square'), landscape: THUMB('a1', 'landscape'), portrait: THUMB('a1', 'portrait') });
  });

  it('use the picture as it is for a cut YMove lacks', () => {
    const exercise = { id: 'a1', title: 'Plank', thumbnails: { default: THUMB('a1', 'default'), square: THUMB('a1', 'square') } };
    expect(shapeThumbnails(exercise)).toEqual({ square: THUMB('a1', 'square'), landscape: THUMB('a1', 'default'), portrait: THUMB('a1', 'default') });
  });

  it('are the exercise\'s own thumbnailUrl when it lists no cuts', () => {
    const exercise = { id: 'a1', title: 'Plank', thumbnailUrl: 'https://img.example.com/a1.jpg' };
    expect(shapeThumbnails(exercise)).toEqual({ square: 'https://img.example.com/a1.jpg', landscape: 'https://img.example.com/a1.jpg', portrait: 'https://img.example.com/a1.jpg' });
  });

  it('are only https addresses: another kind of address is not sent', () => {
    const exercise = { id: 'a1', title: 'Plank', thumbnailUrl: 'http://img.example.com/a1.jpg', thumbnails: { square: 'javascript:alert(1)', landscape: 'https://img.example.com/a b.jpg' } };
    expect(shapeThumbnails(exercise)).toBeNull();
  });

  it.each([
    ['nothing', null],
    ['something that is not an exercise', 'Plank'],
    ['an exercise with no picture', { id: 'a1', title: 'Plank' }],
  ])('are nothing for %s', (_name, exercise) => {
    expect(shapeThumbnails(exercise)).toBeNull();
  });

  it('carry nothing else YMove said about the exercise (no video, no title, no description)', () => {
    const exercise = ex('a1', 'Plank', null, { videoUrl: 'https://vz.example.com/a1.mp4?token=secret', description: 'text', videos: [{ videoUrl: 'https://vz.example.com/a1.mp4?token=secret' }] });
    const sent = JSON.stringify(shapeThumbnails(exercise));
    expect(sent).not.toContain('mp4');
    expect(sent).not.toContain('token');
    expect(Object.keys(shapeThumbnails(exercise)).sort()).toEqual(['landscape', 'portrait', 'square']);
  });
});

describe('looking the pictures up', () => {
  const fetchFor = (table) => jest.fn(async (url) => {
    const query = decodeURIComponent(new URL(url).searchParams.get('search'));
    const answer = table[query];
    return answer === undefined ? listOf() : answer;
  });

  it('asks YMove once for each name, as a list with no videos, and picks the exercise that is the one asked for', async () => {
    const fetchFn = fetchFor({
      Plank: listOf(ex('p1', 'Plank', null), ex('p2', 'Side Plank', null)),
      'Barbell Squat': listOf(ex('s1', 'Barbell Squat')),
    });
    const answer = await lookupYmoveThumbnails({ names: ['Plank', 'Barbell Squat'], apiKey: KEY, fetchFn });
    expect(answer).toEqual({
      Plank: { square: THUMB('p1', 'square'), landscape: THUMB('p1', 'landscape'), portrait: THUMB('p1', 'portrait') },
      'Barbell Squat': { square: THUMB('s1', 'square'), landscape: THUMB('s1', 'landscape'), portrait: THUMB('s1', 'portrait') },
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    const urls = fetchFn.mock.calls.map(([url]) => url).sort();
    expect(urls).toEqual([
      `${YMOVE_BASE_URL}/exercises?search=Barbell%20Squat&pageSize=10&includeVideos=false`,
      `${YMOVE_BASE_URL}/exercises?search=Plank&pageSize=10&includeVideos=false`,
    ]);
  });

  it('never asks for a video: no exercise is fetched whole', async () => {
    const fetchFn = fetchFor({ Plank: listOf(ex('p1', 'Plank', null)) });
    await lookupYmoveThumbnails({ names: ['Plank'], apiKey: KEY, fetchFn });
    expect(fetchFn.mock.calls.every(([url]) => url.includes('includeVideos=false') && !/\/exercises\/[^?]/.test(url))).toBe(true);
  });

  it('asks with the key in the X-API-Key header and nowhere else', async () => {
    const fetchFn = fetchFor({ Plank: listOf(ex('p1', 'Plank', null)) });
    const answer = await lookupYmoveThumbnails({ names: ['Plank'], apiKey: KEY, fetchFn });
    expect(fetchFn.mock.calls.every(([, options]) => options.headers['X-API-Key'] === KEY)).toBe(true);
    expect(fetchFn.mock.calls.every(([url]) => !url.includes(KEY))).toBe(true);
    expect(JSON.stringify(answer)).not.toContain(KEY);
  });

  it('says null for a name YMove has no exercise for, and for one that is only a close name (a wrong picture is worse than none)', async () => {
    const fetchFn = fetchFor({
      'Bicep Curl': listOf(ex('c1', 'Barbell Curl'), ex('c2', 'Hammer Curl', 'dumbbell')),
      Zottman: listOf(),
    });
    const answer = await lookupYmoveThumbnails({ names: ['Bicep Curl', 'Zottman'], apiKey: KEY, fetchFn });
    expect(answer).toEqual({ 'Bicep Curl': null, Zottman: null });
  });

  it('says null for the exercise it picked when that has no picture at all', async () => {
    const fetchFn = fetchFor({ Plank: listOf({ id: 'p1', title: 'Plank' }) });
    await expect(lookupYmoveThumbnails({ names: ['Plank'], apiKey: KEY, fetchFn })).resolves.toEqual({ Plank: null });
  });

  it('leaves a name out when YMove could not be asked, so that it is not taken for "none"', async () => {
    const fetchFn = jest.fn(async (url) => (url.includes('search=Plank') ? json({ error: 'slow down' }, 429) : listOf(ex('s1', 'Barbell Squat'))));
    const answer = await lookupYmoveThumbnails({ names: ['Plank', 'Barbell Squat'], apiKey: KEY, fetchFn });
    expect(Object.keys(answer)).toEqual(['Barbell Squat']);
    expect('Plank' in answer).toBe(false);
  });

  it('leaves every name out when YMove cannot be reached, and does not throw', async () => {
    const fetchFn = jest.fn(async () => { throw new Error('down'); });
    await expect(lookupYmoveThumbnails({ names: ['Plank', 'Barbell Squat'], apiKey: KEY, fetchFn })).resolves.toEqual({});
  });

  it('asks about no more than two names at a time (YMove refuses requests that come too fast)', async () => {
    let running = 0;
    let most = 0;
    const fetchFn = jest.fn(async () => {
      running += 1;
      most = Math.max(most, running);
      await new Promise((resolve) => { setTimeout(resolve, 5); });
      running -= 1;
      return listOf();
    });
    const names = Array.from({ length: 7 }, (_, i) => `Exercise ${i}`);
    const answer = await lookupYmoveThumbnails({ names, apiKey: KEY, fetchFn });
    expect(REQUESTS_AT_ONCE).toBe(2);
    expect(most).toBe(2);
    expect(Object.keys(answer)).toHaveLength(7);
  });
});
