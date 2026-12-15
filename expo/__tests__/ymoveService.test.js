// The phone's side of the YMove exercise videos (services/ymoveService.js): it asks the getYmoveExercise function with an exercise's name and uses what
// comes back if it is a video it can play. It never throws, so the workout screen can go on to its other source, and it keeps nothing.
const mockCall = jest.fn();
const mockHttpsCallable = jest.fn(() => mockCall);
jest.mock('firebase/functions', () => ({ httpsCallable: (...args) => mockHttpsCallable(...args) }));
jest.mock('../src/config/firebase', () => ({ functions: { name: 'functions' } }));

import { readYmoveDemo, findYmoveDemo } from '../services/ymoveService';

const GOOD = { id: 'ex-2', title: 'Barbell Bench Press', videoUrl: 'https://cdn.example.com/2.mp4', imageUrl: 'https://img.example.com/2.jpg' };

beforeEach(() => {
  mockCall.mockReset().mockResolvedValue({ data: GOOD });
  // restoreAllMocks (below) also clears what a jest.fn() was given, so it is given again for each test
  mockHttpsCallable.mockReset().mockImplementation(() => mockCall);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('reading what the function sent', () => {
  it('is the video and the picture', () => {
    expect(readYmoveDemo(GOOD)).toEqual({ videoUrl: 'https://cdn.example.com/2.mp4', imageUrl: 'https://img.example.com/2.jpg' });
  });

  it('has no picture when there is none that can be shown', () => {
    expect(readYmoveDemo({ videoUrl: 'https://cdn.example.com/2.mp4', imageUrl: null })).toEqual({ videoUrl: 'https://cdn.example.com/2.mp4', imageUrl: null });
    expect(readYmoveDemo({ videoUrl: 'https://cdn.example.com/2.mp4', imageUrl: 'http://img.example.com/2.jpg' }).imageUrl).toBeNull();
    expect(readYmoveDemo({ videoUrl: ' https://cdn.example.com/2.mp4 ' }).videoUrl).toBe('https://cdn.example.com/2.mp4');
  });

  it.each([
    ['nothing', null],
    ['something that is not an object', 'https://cdn.example.com/2.mp4'],
    ['no video', { imageUrl: 'https://img.example.com/2.jpg' }],
    ['a video that is not https', { videoUrl: 'http://cdn.example.com/2.mp4' }],
    ['a video that is not an address', { videoUrl: 'javascript:alert(1)' }],
    ['a video address with a space in it', { videoUrl: 'https://cdn.example.com/a b.mp4' }],
    ['a video that is not text', { videoUrl: { url: 'https://cdn.example.com/2.mp4' } }],
  ])('is nothing for %s', (_name, data) => {
    expect(readYmoveDemo(data)).toBeNull();
  });
});

describe('asking for a video', () => {
  it('asks the getYmoveExercise function with the name, and sends back the video and picture', async () => {
    await expect(findYmoveDemo('Barbell Bench Press')).resolves.toEqual({ videoUrl: GOOD.videoUrl, imageUrl: GOOD.imageUrl });
    expect(mockHttpsCallable).toHaveBeenCalledWith({ name: 'functions' }, 'getYmoveExercise');
    expect(mockCall).toHaveBeenCalledWith({ query: 'Barbell Bench Press' });
  });

  it('trims the name, and asks for no name that is empty or not text', async () => {
    await findYmoveDemo('  Push-Up ');
    expect(mockCall).toHaveBeenCalledWith({ query: 'Push-Up' });
    mockCall.mockClear();
    for (const name of ['', '   ', null, undefined, 42, {}]) await expect(findYmoveDemo(name)).resolves.toBeNull();
    expect(mockCall).not.toHaveBeenCalled();
  });

  it('is nothing when the function has no match (it answers null)', async () => {
    mockCall.mockResolvedValue({ data: null });
    await expect(findYmoveDemo('Bicep Curl')).resolves.toBeNull();
  });

  it('is nothing, and does not throw, when the function fails: not deployed yet, signed out, YMove not set up, no network', async () => {
    for (const code of ['functions/not-found', 'functions/unauthenticated', 'functions/failed-precondition', 'functions/unavailable']) {
      mockCall.mockRejectedValueOnce(Object.assign(new Error(code), { code }));
      await expect(findYmoveDemo('Barbell Bench Press')).resolves.toBeNull();
    }
    expect(console.warn).toHaveBeenCalledTimes(4);
  });

  it('is nothing when what comes back is not a video it can play', async () => {
    mockCall.mockResolvedValue({ data: { id: 'x', videoUrl: 'ftp://cdn.example.com/2.mp4' } });
    await expect(findYmoveDemo('Barbell Bench Press')).resolves.toBeNull();
  });

  it('asks again every time: it keeps nothing, because the video links expire', async () => {
    await findYmoveDemo('Barbell Bench Press');
    await findYmoveDemo('Barbell Bench Press');
    expect(mockCall).toHaveBeenCalledTimes(2);
  });
});
