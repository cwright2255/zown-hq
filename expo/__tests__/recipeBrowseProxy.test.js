// The cloud functions behind the Recipes tab's browse (functions/src/index.js): Spoonacular's answer goes back to the app cut down to
// the fields the tab reads (functions/src/recipeBrowseTrim.js). index.js is loaded with the Firebase packages replaced by small
// fakes, and fetch replaced, so nothing leaves the test.

jest.mock('firebase-admin/app', () => ({ initializeApp: jest.fn() }), { virtual: true });
jest.mock('firebase-admin/firestore', () => ({ getFirestore: () => ({}), FieldValue: {} }), { virtual: true });
jest.mock('firebase-admin/messaging', () => ({ getMessaging: () => ({}) }), { virtual: true });
jest.mock('firebase-admin/auth', () => ({ getAuth: () => ({}) }), { virtual: true });
jest.mock('firebase-admin/storage', () => ({ getStorage: () => ({ bucket: () => ({}) }) }), { virtual: true });
jest.mock('firebase-functions/v2/https', () => {
  class HttpsError extends Error {
    constructor(code, message, details) { super(message); this.code = code; this.details = details; }
  }
  return { onCall: (opts, handler) => Object.assign(handler, { __opts: opts }), onRequest: (opts, handler) => handler, HttpsError };
}, { virtual: true });
jest.mock('firebase-functions/v2/firestore', () => ({ onDocumentCreated: (opts, handler) => handler, onDocumentDeleted: (opts, handler) => handler }), { virtual: true });
jest.mock('firebase-functions/params', () => ({ defineSecret: (name) => ({ name, value: () => 'secret-' + name }) }), { virtual: true });
jest.mock('openai', () => ({ __esModule: true, default: class OpenAI {} }), { virtual: true });
jest.mock('../functions/src/accountErasure.js', () => ({ eraseUserAccount: jest.fn() }));

import { mapBrowseResult } from '../lib/recipePicks';

const AUTH = { uid: 'u1' };
let fns;
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
const call = (name, data, auth = AUTH) => fns[name]({ auth, data });

// A recipe the way Spoonacular sends it with its information and nutrition on: much more than the tab reads.
const whole = (id, calories = 520) => ({
  id,
  title: `Recipe ${id}`,
  image: `https://img.spoonacular.com/recipes/${id}-312x231.jpg`,
  readyInMinutes: 30,
  healthScore: 70,
  aggregateLikes: 12,
  servings: 4,
  dishTypes: ['lunch'],
  cuisines: ['Italian'],
  summary: 'a long summary '.repeat(200),
  analyzedInstructions: [{ steps: Array.from({ length: 6 }, (_, n) => ({ number: n, step: 'do a thing '.repeat(20), equipment: [{ name: 'pan' }] })) }],
  nutrition: {
    nutrients: [
      { name: 'Calories', amount: calories, unit: 'kcal' }, { name: 'Protein', amount: 31, unit: 'g' }, { name: 'Carbohydrates', amount: 40, unit: 'g' },
      { name: 'Fat', amount: 14, unit: 'g' }, { name: 'Sodium', amount: 900, unit: 'mg' }, { name: 'Vitamin C', amount: 8, unit: 'mg' },
    ],
    ingredients: Array.from({ length: 10 }, (_, n) => ({ id: n, name: `ingredient ${n}`, nutrients: Array.from({ length: 30 }, (_, k) => ({ name: `n${k}`, amount: 1 })) })),
    flavonoids: Array.from({ length: 25 }, (_, n) => ({ name: `f${n}`, amount: 1 })),
  },
});

beforeEach(() => {
  jest.resetModules();
  fns = require('../functions/src/index.js');
  global.fetch = jest.fn(async () => json({ results: [] }));
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { jest.restoreAllMocks(); delete global.fetch; });

describe('browseSpoonacularRecipes', () => {
  it('sends back each recipe cut down to what the tab reads, with the rest of the answer as it came', async () => {
    global.fetch.mockResolvedValue(json({ offset: 0, number: 2, totalResults: 90, results: [whole(1), whole(2)] }));
    const answer = await call('browseSpoonacularRecipes', { params: { type: 'lunch' }, number: 2 });
    expect(answer).toMatchObject({ offset: 0, number: 2, totalResults: 90 });
    expect(answer.results).toHaveLength(2);
    expect(Object.keys(answer.results[0]).sort()).toEqual([
      'aggregateLikes', 'cuisines', 'dishTypes', 'healthScore', 'id', 'image', 'nutrition', 'readyInMinutes', 'servings', 'title',
    ]);
    expect(JSON.stringify(answer).length).toBeLessThan(JSON.stringify(whole(1)).length / 4);
  });

  it('gives the app the same cards as the whole answer would have', async () => {
    const recipes = [whole(1, 480), whole(2, 610)];
    global.fetch.mockResolvedValue(json({ results: recipes }));
    const answer = await call('browseSpoonacularRecipes', { params: {}, number: 2 });
    expect(answer.results.map(mapBrowseResult)).toEqual(recipes.map(mapBrowseResult));
  });

  it('still asks Spoonacular for the information and nutrition the figures come from', async () => {
    await call('browseSpoonacularRecipes', { params: { type: 'lunch', minProtein: '10' }, number: 36 });
    const url = new URL(global.fetch.mock.calls[0][0]);
    expect(url.pathname).toBe('/recipes/complexSearch');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      type: 'lunch', minProtein: '10', number: '36', addRecipeInformation: 'true', addRecipeNutrition: 'true', apiKey: 'secret-SPOONACULAR_API_KEY',
    });
  });

  it('needs a signed-in caller', async () => {
    await expect(call('browseSpoonacularRecipes', { params: {}, number: 2 }, null)).rejects.toMatchObject({ code: 'unauthenticated' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('says so, without the key, when Spoonacular refuses', async () => {
    global.fetch.mockResolvedValue(json({ message: 'Your daily points limit of 150 has been reached.' }, 402));
    const error = await call('browseSpoonacularRecipes', { params: {}, number: 2 }).catch((e) => e);
    expect(error).toMatchObject({ code: 'internal' });
    expect(error.message).toContain('402');
    expect(error.message).not.toContain('secret-');
  });

  it('says so when the answer has no list of results', async () => {
    global.fetch.mockResolvedValue(json({ results: 'x' }));
    await expect(call('browseSpoonacularRecipes', { params: {}, number: 2 })).rejects.toMatchObject({ code: 'internal' });
  });
});

describe('browseSpoonacularRecipesBatch', () => {
  const sections = [
    { key: 'pool', params: { type: 'lunch' }, number: 36 },
    { key: 'postWorkout', params: { minProtein: '20' }, number: 6 },
  ];

  it('sends back each section with its recipes cut down, in the shape the app reads', async () => {
    global.fetch.mockImplementation(async (url) => json({ results: new URL(url).searchParams.get('minProtein') === '20' ? [whole(3)] : [whole(1), whole(2)] }));
    const answer = await call('browseSpoonacularRecipesBatch', { sections });
    expect(answer.sections.map((s) => [s.key, s.results.map((r) => r.id)])).toEqual([['pool', [1, 2]], ['postWorkout', [3]]]);
    answer.sections.forEach((s) => s.results.forEach((r) => {
      expect(r).not.toHaveProperty('summary');
      expect(r).not.toHaveProperty('analyzedInstructions');
      expect(r.nutrition.nutrients.map((n) => n.name).sort()).toEqual(['Calories', 'Carbohydrates', 'Fat', 'Protein']);
      expect(r.nutrition).not.toHaveProperty('ingredients');
    }));
    expect(answer.sections.flatMap((s) => s.results).map(mapBrowseResult)).toEqual([whole(1), whole(2), whole(3)].map(mapBrowseResult));
  });

  it('asks Spoonacular for all the sections at once', async () => {
    let open = 0;
    let most = 0;
    global.fetch.mockImplementation(async () => {
      open += 1;
      most = Math.max(most, open);
      await new Promise((resolve) => setImmediate(resolve));
      open -= 1;
      return json({ results: [] });
    });
    await call('browseSpoonacularRecipesBatch', { sections });
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(most).toBe(2);
  });

  it('gives an empty section, and the others as they are, when one section fails', async () => {
    global.fetch.mockImplementation(async (url) => (new URL(url).searchParams.get('minProtein') === '20' ? json({ message: 'down' }, 500) : json({ results: [whole(1)] })));
    const answer = await call('browseSpoonacularRecipesBatch', { sections });
    expect(answer.sections.map((s) => [s.key, s.results.length])).toEqual([['pool', 1], ['postWorkout', 0]]);
  });

  it('gives an empty section when a request throws', async () => {
    global.fetch.mockRejectedValue(new Error('network down'));
    const answer = await call('browseSpoonacularRecipesBatch', { sections });
    expect(answer.sections.map((s) => s.results)).toEqual([[], []]);
  });

  it('refuses a call with no sections, and a caller who is not signed in', async () => {
    await expect(call('browseSpoonacularRecipesBatch', { sections: [] })).rejects.toMatchObject({ code: 'invalid-argument' });
    await expect(call('browseSpoonacularRecipesBatch', {})).rejects.toMatchObject({ code: 'invalid-argument' });
    await expect(call('browseSpoonacularRecipesBatch', { sections }, null)).rejects.toMatchObject({ code: 'unauthenticated' });
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
