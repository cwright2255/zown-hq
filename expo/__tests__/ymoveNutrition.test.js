// The food and recipe requests to YMove (functions/src/ymoveNutrition.js). Nothing here reaches YMove: the answers are written out in the shapes its
// docs show ({ data, pagination }; a food with servingSize, calories, sodium...; a recipe with ingredients and instructions), so what these tests
// prove is the asking and the reading of an answer, not what YMove really says. The check against the real service is `node scripts/ymoveFoodCheck.js`.
import { YMOVE_BASE_URL, TIMEOUT_MS } from '../functions/src/ymoveExercise';
import {
  searchYmoveFoods, getYmoveFood, lookupYmoveBarcode, searchYmoveRecipes, getYmoveRecipe, getYmoveUsage,
} from '../functions/src/ymoveNutrition';

const KEY = 'ym_test_key_0123456789';
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const food = (over = {}) => ({ id: 'f1', shortName: 'Chicken Breast', servingSize: 100, calories: 165, ...over });

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const asked = (fetchFn, n = 0) => ({ url: fetchFn.mock.calls[n][0], options: fetchFn.mock.calls[n][1] });

describe('searching foods', () => {
  it('asks for a page of foods by the search term, with the key in the X-API-Key header and a limit on the wait', async () => {
    const fetchFn = jest.fn(async () => json({ data: [food()], pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 } }));
    await searchYmoveFoods({ query: 'mac & cheese/2?', apiKey: KEY, fetchFn });
    const { url, options } = asked(fetchFn);
    expect(url).toBe(`${YMOVE_BASE_URL}/foods?query=mac%20%26%20cheese%2F2%3F&pageSize=20`);
    expect(options.headers).toEqual({ 'X-API-Key': KEY, Accept: 'application/json' });
    expect(options.signal).toBeInstanceOf(AbortSignal);
    expect(TIMEOUT_MS).toBe(8000);
  });

  it('can ask for another page size and favour a country', async () => {
    const fetchFn = jest.fn(async () => json({ data: [] }));
    await searchYmoveFoods({ query: 'milk', apiKey: KEY, pageSize: 5, country: 'US', fetchFn });
    expect(asked(fetchFn).url).toBe(`${YMOVE_BASE_URL}/foods?query=milk&pageSize=5&country=US`);
  });

  it('can ask for the foods of one source, and leaves out any other value, which means all of them', async () => {
    const fetchFn = jest.fn(async () => json({ data: [] }));
    await searchYmoveFoods({ query: 'milk', apiKey: KEY, source: 'usda', fetchFn });
    expect(asked(fetchFn).url).toBe(`${YMOVE_BASE_URL}/foods?query=milk&pageSize=20&source=usda`);
    await searchYmoveFoods({ query: 'milk', apiKey: KEY, country: 'US', source: 'openfoodfacts', fetchFn });
    expect(asked(fetchFn, 1).url).toBe(`${YMOVE_BASE_URL}/foods?query=milk&pageSize=20&country=US&source=openfoodfacts`);
    for (const [n, source] of [[2, 'staple'], [3, 'USDA'], [4, '']]) {
      // eslint-disable-next-line no-await-in-loop
      await searchYmoveFoods({ query: 'milk', apiKey: KEY, source, fetchFn });
      expect(asked(fetchFn, n).url).toBe(`${YMOVE_BASE_URL}/foods?query=milk&pageSize=20`);
    }
    await searchYmoveFoods({ query: 'milk', apiKey: KEY, source: 'usda&pageSize=1', fetchFn });
    expect(asked(fetchFn, 5).url).toBe(`${YMOVE_BASE_URL}/foods?query=milk&pageSize=20`);
  });

  it('gives the foods and the total YMove counts, which is more than the page', async () => {
    const fetchFn = async () => json({ data: [food(), food({ id: 'f2' })], pagination: { page: 1, pageSize: 2, total: 57, totalPages: 29 } });
    await expect(searchYmoveFoods({ query: 'chicken', apiKey: KEY, fetchFn })).resolves.toEqual({ items: [food(), food({ id: 'f2' })], total: 57 });
  });

  it('reads a bare list, and the page when there is no total', async () => {
    await expect(searchYmoveFoods({ query: 'x', apiKey: KEY, fetchFn: async () => json([food()]) })).resolves.toEqual({ items: [food()], total: 1 });
    await expect(searchYmoveFoods({ query: 'x', apiKey: KEY, fetchFn: async () => json({ data: [food(), food()] }) })).resolves.toEqual({ items: [food(), food()], total: 2 });
  });

  it('gives an empty page, not null, when YMove answers with something that is not a list', async () => {
    await expect(searchYmoveFoods({ query: 'x', apiKey: KEY, fetchFn: async () => json({ data: 'nope' }) })).resolves.toEqual({ items: [], total: 0 });
    await expect(searchYmoveFoods({ query: 'x', apiKey: KEY, fetchFn: async () => json({}) })).resolves.toEqual({ items: [], total: 0 });
  });

  it.each([
    ['refuses (a wrong key, a limit)', async () => json({ error: 'no' }, 401)],
    ['is cut off', async () => { throw new Error('aborted'); }],
    ['sends something that is not JSON', async () => ({ ok: true, status: 200, json: async () => { throw new Error('bad'); } })],
  ])('is null, and nothing is thrown, when YMove %s', async (_name, fetchFn) => {
    await expect(searchYmoveFoods({ query: 'x', apiKey: KEY, fetchFn })).resolves.toBeNull();
  });

  it('never logs the key, nor what was searched for', async () => {
    await searchYmoveFoods({ query: 'secret lunch', apiKey: KEY, fetchFn: async () => json({}, 429) });
    await searchYmoveFoods({ query: 'secret lunch', apiKey: KEY, fetchFn: async () => { throw new Error(`down ${KEY}`); } });
    const logged = JSON.stringify(console.warn.mock.calls);
    expect(logged).toContain('429');
    expect(logged).not.toContain(KEY);
    expect(logged).not.toContain('secret lunch');
    expect(logged).toContain('[ymoveNutrition]');
  });
});

describe('one food', () => {
  it('is fetched by its id, as one piece of the address, and read from `data` or bare', async () => {
    const fetchFn = jest.fn(async () => json({ data: food({ id: 'staple:banana' }) }));
    await expect(getYmoveFood({ id: 'staple:banana', apiKey: KEY, fetchFn })).resolves.toEqual(food({ id: 'staple:banana' }));
    expect(asked(fetchFn).url).toBe(`${YMOVE_BASE_URL}/foods/staple%3Abanana`);
    await expect(getYmoveFood({ id: 5, apiKey: KEY, fetchFn: async () => json(food()) })).resolves.toEqual(food());
  });

  it('is null when it cannot be fetched or is not an item', async () => {
    await expect(getYmoveFood({ id: 'x', apiKey: KEY, fetchFn: async () => json({}, 404) })).resolves.toBeNull();
    await expect(getYmoveFood({ id: 'x', apiKey: KEY, fetchFn: async () => json({ data: [food()] }) })).resolves.toBeNull();
  });
});

describe('a barcode', () => {
  it('is looked up with the code as one piece of the address, and a country when one is given', async () => {
    const fetchFn = jest.fn(async () => json({ data: food({ id: 'b1', barcode: '041631000564' }) }));
    await lookupYmoveBarcode({ code: '041631000564', apiKey: KEY, fetchFn });
    expect(asked(fetchFn).url).toBe(`${YMOVE_BASE_URL}/foods/barcode/041631000564`);
    expect(asked(fetchFn).options.headers['X-API-Key']).toBe(KEY);
    await lookupYmoveBarcode({ code: '3017620422003', apiKey: KEY, country: 'fr', fetchFn });
    expect(asked(fetchFn, 1).url).toBe(`${YMOVE_BASE_URL}/foods/barcode/3017620422003?country=fr`);
  });

  it('puts only the code in its place in the address, whatever was typed, and limits the wait', async () => {
    const fetchFn = jest.fn(async () => json({ data: food() }));
    await lookupYmoveBarcode({ code: '04 16/31?x', apiKey: KEY, fetchFn });
    expect(asked(fetchFn).url).toBe(`${YMOVE_BASE_URL}/foods/barcode/04%2016%2F31%3Fx`);
    expect(asked(fetchFn).options.signal).toBeInstanceOf(AbortSignal);
  });

  it('gives the product when YMove has it, read from `data` or bare', async () => {
    await expect(lookupYmoveBarcode({ code: '1', apiKey: KEY, fetchFn: async () => json({ data: food() }) })).resolves.toEqual({ found: true, food: food() });
    await expect(lookupYmoveBarcode({ code: '1', apiKey: KEY, fetchFn: async () => json(food()) })).resolves.toEqual({ found: true, food: food() });
  });

  it('says there is no such product on a 404, which is not a failure to ask', async () => {
    await expect(lookupYmoveBarcode({ code: '1', apiKey: KEY, fetchFn: async () => json({}, 404) })).resolves.toEqual({ found: false });
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('says there is no such product when the answer is empty', async () => {
    await expect(lookupYmoveBarcode({ code: '1', apiKey: KEY, fetchFn: async () => json({ data: null }) })).resolves.toEqual({ found: false });
  });

  it.each([
    ['refuses', async () => json({}, 401)],
    ['limits', async () => json({}, 429)],
    ['fails', async () => json({}, 500)],
    ['is cut off', async () => { throw new Error('aborted'); }],
  ])('is null, not "no such product", when YMove %s', async (_name, fetchFn) => {
    await expect(lookupYmoveBarcode({ code: '1', apiKey: KEY, fetchFn })).resolves.toBeNull();
  });

  it('never logs the key or the code', async () => {
    await lookupYmoveBarcode({ code: '4006381333931', apiKey: KEY, fetchFn: async () => json({}, 500) });
    await lookupYmoveBarcode({ code: '4006381333931', apiKey: KEY, fetchFn: async () => { throw new Error(`down ${KEY}`); } });
    const logged = JSON.stringify(console.warn.mock.calls);
    expect(logged).not.toContain(KEY);
    expect(logged).not.toContain('4006381333931');
  });
});

describe('recipes', () => {
  const recipe = (over = {}) => ({ id: 'r1', slug: 'chicken-bowl', title: 'Chicken Bowl', calories: 450, ...over });

  it('are searched by a word and by the filters the app would use, each only when it has a value', async () => {
    const fetchFn = jest.fn(async () => json({ data: [recipe()], pagination: { total: 120 } }));
    await searchYmoveRecipes({ query: 'chicken & rice', filters: { diet: 'high_protein', mealType: 'dinner', maxCalories: 600, minProtein: 0, cuisine: '', maxTime: undefined, difficulty: null }, apiKey: KEY, pageSize: 10, fetchFn });
    expect(asked(fetchFn).url).toBe(`${YMOVE_BASE_URL}/recipes/search?query=chicken%20%26%20rice&pageSize=10&page=1&diet=high_protein&mealType=dinner&maxCalories=600&minProtein=0`);
    expect(asked(fetchFn).options.headers['X-API-Key']).toBe(KEY);
  });

  it('can be searched by filters alone, and another page', async () => {
    const fetchFn = jest.fn(async () => json({ data: [] }));
    await searchYmoveRecipes({ filters: { diet: 'vegan' }, apiKey: KEY, page: 3, fetchFn });
    expect(asked(fetchFn).url).toBe(`${YMOVE_BASE_URL}/recipes/search?pageSize=20&page=3&diet=vegan`);
  });

  it('give the page and the total, or null when YMove could not be asked', async () => {
    await expect(searchYmoveRecipes({ query: 'x', apiKey: KEY, fetchFn: async () => json({ data: [recipe()], pagination: { total: 2999 } }) })).resolves.toEqual({ items: [recipe()], total: 2999 });
    await expect(searchYmoveRecipes({ query: 'x', apiKey: KEY, fetchFn: async () => json({}, 500) })).resolves.toBeNull();
  });

  it('are fetched whole by id or slug', async () => {
    const whole = recipe({ ingredients: [{ name: 'chicken', quantity: 200, unit: 'g', gramsEquivalent: 200 }], instructions: ['Cook.'] });
    const fetchFn = jest.fn(async () => json({ data: whole }));
    await expect(getYmoveRecipe({ id: 'chicken-bowl', apiKey: KEY, fetchFn })).resolves.toEqual(whole);
    expect(asked(fetchFn).url).toBe(`${YMOVE_BASE_URL}/recipes/chicken-bowl`);
    await getYmoveRecipe({ id: 'a b/c?d', apiKey: KEY, fetchFn });
    expect(asked(fetchFn, 1).url).toBe(`${YMOVE_BASE_URL}/recipes/a%20b%2Fc%3Fd`);
    await expect(getYmoveRecipe({ id: 'x', apiKey: KEY, fetchFn: async () => json({}, 404) })).resolves.toBeNull();
  });
});

describe('the account usage', () => {
  it('is what YMove sends, read from `data` or bare, or null', async () => {
    const fetchFn = jest.fn(async () => json({ data: { plan: 'pro', monthlyExercisesUsed: 3, monthlyExerciseLimit: 350 } }));
    await expect(getYmoveUsage({ apiKey: KEY, fetchFn })).resolves.toEqual({ plan: 'pro', monthlyExercisesUsed: 3, monthlyExerciseLimit: 350 });
    expect(asked(fetchFn).url).toBe(`${YMOVE_BASE_URL}/usage`);
    await expect(getYmoveUsage({ apiKey: KEY, fetchFn: async () => json({ plan: 'trial' }) })).resolves.toEqual({ plan: 'trial' });
    await expect(getYmoveUsage({ apiKey: KEY, fetchFn: async () => json({}, 401) })).resolves.toBeNull();
  });
});
