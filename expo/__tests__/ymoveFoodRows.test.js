// YMove's foods as the rows the app reads (functions/src/ymoveFoodRows.js), the three food functions in functions/src/index.js built on them, and the one
// retry on a 429. The foods are written as YMove sent them in the first real run of the food check (15 December 2026, docs/DEVICE_CHECKS.md), so what these
// tests prove is the conversion, the order and what is left out, not what YMove says today.
const mockCall = jest.fn();
const mockUsda = jest.fn();
jest.mock('firebase/functions', () => ({
  httpsCallable: (_functions, name) => (name === 'searchUsdaFoods' ? mockUsda : mockCall),
}), { virtual: true });
jest.mock('../src/config/firebase', () => ({ functions: {} }));

import fs from 'fs';
import path from 'path';
import { searchFoodsDetailed, getFoodById } from '../services/calorieApiService';
import { foodFromBarcode } from '../lib/barcodeFood';
import { YMOVE_BASE_URL } from '../functions/src/ymoveExercise';
import { retryingFetch } from '../functions/src/ymoveNutrition';
import {
  isStaple, foodRowFromYmove, foodRowsFromYmove, barcodeAnswerFromYmove, searchFoodRows, foodRowById, barcodeAnswer, isBarcode,
} from '../functions/src/ymoveFoodRows';

const KEY = 'ym_test_key_0123456789';
const json = (body, status = 200) => ({ ok: status < 400, status, headers: new Headers(), json: async () => body });

const bananaUsda = {
  id: 'u1', displayName: 'Bananas (raw)', brand: null, servingSize: 126, servingDescription: 'NLEA serving', calories: 112.1, protein: 1.4, fat: 0.4, carbs: 28.7,
  fiber: 3.2, sugar: 15.2, sodium: 1.3, saturatedFat: 0.1, source: 'usda', imageUrl: 'https://img.example/banana.jpg',
};
const bananaStaple = { id: 'staple:banana', displayName: 'Banana', servingSize: 100, calories: 105, protein: 1.3, fat: 0.3, carbs: 27, fiber: null, sugar: null, sodium: null, saturatedFat: null, source: 'staple' };
const nutella = {
  id: 'o1', displayName: 'Nutella (Nutella)', brand: 'Nutella', servingSize: 15, calories: 80.9, protein: 0.9, fat: 4.6, carbs: 8.6, fiber: null, sugar: 8.5, sodium: 4.5,
  saturatedFat: 1.6, barcode: '3017620422003', source: 'openfoodfacts',
};
const emptyProduct = { id: 'o2', displayName: 'Product 041631000564', servingSize: 100, calories: 0, protein: 0, fat: 0, carbs: 0, source: 'openfoodfacts' };
const food = (over = {}) => ({ id: 'f', displayName: 'Chicken Breast (raw, meat & skin)', servingSize: 100, calories: 172, source: 'usda', ...over });

describe('a staple', () => {
  it('is YMove\'s own short list: by its source or by its id', () => {
    expect(isStaple(bananaStaple)).toBe(true);
    expect(isStaple({ id: 'staple:egg' })).toBe(true);
    expect(isStaple({ id: 12, source: 'staple' })).toBe(true);
    expect(isStaple(bananaUsda)).toBe(false);
    expect(isStaple(nutella)).toBe(false);
    expect(isStaple(null)).toBe(false);
    expect(isStaple({})).toBe(false);
  });
});

describe('one food as a row', () => {
  it('has every figure per 100 g, from the serving weight, to a tenth, with sodium in mg', () => {
    expect(foodRowFromYmove(bananaUsda)).toEqual({
      id: 'u1', name: 'Bananas (raw)', serving_size: 100, serving_unit: 'g', calories_100g: 89, protein_100g: 1.1, carbs_100g: 22.8, fat_100g: 0.3,
      fiber_100g: 2.5, sugar_100g: 12.1, saturated_fat_100g: 0.1, sodium_100g: 1, image_url: 'https://img.example/banana.jpg',
    });
  });

  it('takes the brand out of the name, since the brand is its own field, and only when it is the brand in the name\'s brackets', () => {
    const row = foodRowFromYmove(nutella);
    expect(row.name).toBe('Nutella');
    expect(row.brand_name).toBe('Nutella');
    expect(foodRowFromYmove({ ...nutella, displayName: 'Banana (Huel)', brand: 'Huel' }).name).toBe('Banana');
    expect(foodRowFromYmove({ ...nutella, displayName: 'banana (huel)', brand: 'Huel' }).name).toBe('banana');
    expect(foodRowFromYmove({ ...nutella, displayName: 'Banana (ripe)', brand: 'Huel' }).name).toBe('Banana (ripe)');
    expect(foodRowFromYmove({ ...nutella, displayName: 'Huel', brand: 'Huel' }).name).toBe('Huel');
  });

  it('uses the other names YMove gives a food when there is no display name', () => {
    expect(foodRowFromYmove({ ...bananaUsda, displayName: undefined, name: 'Banana, raw' }).name).toBe('Banana, raw');
    expect(foodRowFromYmove({ ...bananaUsda, displayName: '', name: '', shortName: 'Banana' }).name).toBe('Banana');
  });

  it('prefers the display name to the name, and the name to the short name, when YMove gives more than one', () => {
    expect(foodRowFromYmove({ ...bananaUsda, displayName: 'Bananas (raw)', name: 'Banana, raw', shortName: 'Banana' }).name).toBe('Bananas (raw)');
    expect(foodRowFromYmove({ ...bananaUsda, displayName: '', name: 'Banana, raw', shortName: 'Banana' }).name).toBe('Banana, raw');
  });

  it('leaves no space where the brand was taken off', () => {
    expect(foodRowFromYmove({ ...nutella, displayName: 'Banana   (Huel)', brand: 'Huel' }).name).toBe('Banana');
  });

  it('leaves out a figure YMove does not send, and never makes it 0 (a 0 that YMove sends stays 0)', () => {
    const row = foodRowFromYmove({ ...nutella, fiber: null, sodium: undefined, saturatedFat: '', sugar: 0 });
    expect(row).not.toHaveProperty('fiber_100g');
    expect(row).not.toHaveProperty('sodium_100g');
    expect(row).not.toHaveProperty('saturated_fat_100g');
    expect(row.sugar_100g).toBe(0);
    expect(Object.values(row)).not.toContain(undefined);
  });

  it('reads figures sent as text, and leaves out one that is not a number or is negative', () => {
    const row = foodRowFromYmove({ ...bananaUsda, servingSize: '126', protein: '1.4', fat: 'n/a', carbs: -3, fiber: true });
    expect(row.protein_100g).toBe(1.1);
    expect(row).not.toHaveProperty('fat_100g');
    expect(row).not.toHaveProperty('carbs_100g');
    expect(row).not.toHaveProperty('fiber_100g');
  });

  it('keeps a food with no calories (water), but not one with no calories figure at all', () => {
    expect(foodRowFromYmove(food({ displayName: 'Water', calories: 0 })).calories_100g).toBe(0);
    expect(foodRowFromYmove(food({ calories: null }))).toBeNull();
    expect(foodRowFromYmove(food({ calories: undefined }))).toBeNull();
    expect(foodRowFromYmove(food({ calories: 'many' }))).toBeNull();
    expect(foodRowFromYmove(food({ calories: -1 }))).toBeNull();
  });

  it('is null when there is no serving weight to work from, or no id, or no name', () => {
    for (const servingSize of [null, undefined, 0, -100, 'x', '']) expect(foodRowFromYmove(food({ servingSize }))).toBeNull();
    for (const id of [null, undefined, '']) expect(foodRowFromYmove(food({ id }))).toBeNull();
    expect(foodRowFromYmove(food({ displayName: '', name: '', shortName: '' }))).toBeNull();
    expect(foodRowFromYmove(null)).toBeNull();
    expect(foodRowFromYmove('banana')).toBeNull();
  });

  it('is null for the empty product YMove sends for a barcode it has no product for, but not for a food that merely has the word', () => {
    expect(foodRowFromYmove(emptyProduct)).toBeNull();
    expect(foodRowFromYmove(food({ displayName: 'product 12345' }))).toBeNull();
    expect(foodRowFromYmove(food({ displayName: 'Product Protein Bar' }))).not.toBeNull();
    expect(foodRowFromYmove(food({ displayName: 'Product 19 Cereal' }))).not.toBeNull();
  });

  it('has the id as text, and a picture only when it is a secure address', () => {
    expect(foodRowFromYmove(food({ id: 4711 })).id).toBe('4711');
    expect(foodRowFromYmove(food({ imageUrl: 'http://img.example/a.jpg' }))).not.toHaveProperty('image_url');
    expect(foodRowFromYmove(food({ imageUrl: 'javascript:alert(1)' }))).not.toHaveProperty('image_url');
    expect(foodRowFromYmove(food({ imageUrl: 'HTTPS://img.example/a.jpg' })).image_url).toBe('HTTPS://img.example/a.jpg');
  });
});

describe('the rows for a search', () => {
  const names = (rows) => rows.map((r) => r.name);

  it('leave out the staples and what cannot be a row, and nothing else', () => {
    const rows = foodRowsFromYmove('banana', [bananaStaple, bananaUsda, emptyProduct, { ...bananaUsda, id: 'u2', servingSize: 0 }, nutella]);
    expect(rows.map((r) => r.id)).toEqual(['u1', 'o1']);
  });

  it('are none for anything that is not a list', () => {
    for (const v of [null, undefined, {}, 'x', 5]) expect(foodRowsFromYmove('banana', v)).toEqual([]);
    expect(foodRowsFromYmove('banana', [])).toEqual([]);
  });

  it('put the food named as asked first (YMove put "Chicken Light Meat" before "Chicken Breast")', () => {
    const rows = foodRowsFromYmove('chicken breast', [
      food({ id: '1', displayName: 'Chicken Light Meat (meat & skin, raw)' }),
      food({ id: '2', displayName: 'Chicken Breast (raw, meat & skin)' }),
      food({ id: '3', displayName: 'Chicken Breast Tenders (frozen)' }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(['2', '3', '1']);
  });

  it('put a food with all the words before one with some, and a short name before a long one (YMove put cookies before peanut butter)', () => {
    const rows = foodRowsFromYmove('peanut butter', [
      food({ id: '1', displayName: 'Peanut Butter Fudge (homemade)' }),
      food({ id: '2', displayName: 'Peanut Butter Cookies' }),
      food({ id: '3', displayName: 'Peanut butter', source: 'openfoodfacts' }),
      food({ id: '4', displayName: 'Butter (salted)' }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(['3', '1', '2', '4']);
  });

  it('read a plural as the same word', () => {
    expect(foodRowsFromYmove('egg', [food({ id: '1', displayName: 'Egg Noodles (cooked)' }), food({ id: '2', displayName: 'Eggs' })]).map((r) => r.id)).toEqual(['2', '1']);
    expect(foodRowsFromYmove('eggs', [food({ id: '1', displayName: 'Egg Yolk (raw)' }), food({ id: '2', displayName: 'Egg (raw)' })]).map((r) => r.id)).toEqual(['2', '1']);
    expect(foodRowsFromYmove('peach', [food({ id: '1', displayName: 'Peach Cobbler' }), food({ id: '2', displayName: 'Peaches (raw)' })]).map((r) => r.id)).toEqual(['2', '1']);
  });

  it('read a plural asked for as the singular the food is named', () => {
    const rows = foodRowsFromYmove('bananas', [food({ id: '1', displayName: 'Banana Bread', source: 'usda' }), food({ id: '2', displayName: 'Banana', source: 'openfoodfacts' })]);
    expect(rows.map((r) => r.id)).toEqual(['2', '1']);
  });

  it('put the name with fewer other words first among foods with all the words', () => {
    const rows = foodRowsFromYmove('chicken breast', [food({ id: '1', displayName: 'Chicken Breast Roasted Seasoned' }), food({ id: '2', displayName: 'Chicken Breast Roasted' })]);
    expect(rows.map((r) => r.id)).toEqual(['2', '1']);
  });

  it('put a food with some of the words before one with none', () => {
    const rows = foodRowsFromYmove('peanut butter', [food({ id: '1', displayName: 'Fudge Cookie' }), food({ id: '2', displayName: 'Butter Cookie' })]);
    expect(rows.map((r) => r.id)).toEqual(['2', '1']);
  });

  it('put a food whose brackets hold the missing word before one that lacks it', () => {
    const rows = foodRowsFromYmove('atlantic salmon', [food({ id: '1', displayName: 'Salmon' }), food({ id: '2', displayName: 'Salmon (Atlantic)' })]);
    expect(rows.map((r) => r.id)).toEqual(['2', '1']);
  });

  it('weigh the source before the number of other words in the name', () => {
    const rows = foodRowsFromYmove('chicken breast', [
      food({ id: 'o', displayName: 'Chicken Breast Roasted', source: 'openfoodfacts' }),
      food({ id: 'u', displayName: 'Chicken Breast Roasted Seasoned', source: 'usda' }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(['u', 'o']);
  });

  it('put USDA\'s generic foods before packaged ones of the same fit, and any other source last', () => {
    const rows = foodRowsFromYmove('banana', [
      food({ id: 'x', displayName: 'Banana', source: 'other' }),
      food({ id: 'o', displayName: 'Banana (Huel)', brand: 'Huel', source: 'openfoodfacts' }),
      food({ id: 'u', displayName: 'Bananas (raw)', source: 'usda' }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(['u', 'o', 'x']);
  });

  it('do not let a packaged food that fits better lose to a generic one that fits worse', () => {
    const rows = foodRowsFromYmove('nutella', [food({ id: 'u', displayName: 'Chocolate Spread (hazelnut)', source: 'usda' }), food({ id: 'o', displayName: 'Nutella (Nutella)', brand: 'Nutella', source: 'openfoodfacts' })]);
    expect(rows.map((r) => r.id)).toEqual(['o', 'u']);
  });

  it('count the words in brackets when telling whether a food fits, but not when telling whether it is named as asked', () => {
    const rows = foodRowsFromYmove('white rice cooked', [
      food({ id: '1', displayName: 'Atlantic Cod (cooked, dry heat)' }),
      food({ id: '2', displayName: 'Rice (white, long-grain, cooked)' }),
      food({ id: '3', displayName: 'Corn Grain (yellow)' }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(['2', '1', '3']);
  });

  it('keep YMove\'s own order for foods that fit alike, and for a search with no usable words', () => {
    const same = [food({ id: '1', displayName: 'Apple Pie' }), food({ id: '2', displayName: 'Apple Tart' }), food({ id: '3', displayName: 'Apple Cake' })];
    expect(foodRowsFromYmove('apple', same).map((r) => r.id)).toEqual(['1', '2', '3']);
    expect(foodRowsFromYmove('??', same).map((r) => r.id)).toEqual(['1', '2', '3']);
    expect(names(foodRowsFromYmove('', same))).toEqual(['Apple Pie', 'Apple Tart', 'Apple Cake']);
  });
});

describe('a barcode answer', () => {
  it('is the shape lib/barcodeFood.js reads: per 100 g, with sodium in grams and only the figures the product has', () => {
    expect(barcodeAnswerFromYmove(nutella, '3017620422003')).toEqual({
      found: true,
      barcode: '3017620422003',
      product: { name: 'Nutella', brand: 'Nutella' },
      nutrition_per_100g: { energy_kcal: 539.3, protein_g: 6, carbohydrates_g: 57.3, fat_g: 30.7, sugars_g: 56.7, saturated_fat_g: 10.7, sodium_g: 0.03 },
    });
  });

  it('carries the barcode that was scanned when the product has none, and no brand when it has none', () => {
    const answer = barcodeAnswerFromYmove({ ...bananaUsda, barcode: undefined }, '12345678');
    expect(answer.barcode).toBe('12345678');
    expect(answer.product).toEqual({ name: 'Bananas (raw)' });
    expect(Object.keys(answer.product)).toEqual(['name']);
  });

  it('carries the barcode YMove holds for the product when it is written differently from the one scanned', () => {
    expect(barcodeAnswerFromYmove({ ...nutella, barcode: '0012345678905' }, '012345678905').barcode).toBe('0012345678905');
  });

  it('has sodium in grams with no trailing digits from the division', () => {
    const answer = barcodeAnswerFromYmove({ ...nutella, servingSize: 100, calories: 50, sodium: 4.1 }, '3017620422003');
    expect(answer.nutrition_per_100g.sodium_g).toBe(0.0041);
  });

  it('is not found for the empty product YMove sends for an unknown code, or a food that cannot be a row', () => {
    expect(barcodeAnswerFromYmove(emptyProduct, '041631000564')).toEqual({ found: false });
    expect(barcodeAnswerFromYmove(null, '1')).toEqual({ found: false });
    expect(barcodeAnswerFromYmove({ ...nutella, servingSize: 0 }, '3017620422003')).toEqual({ found: false });
  });

  it('can be read by the app: a product with no sodium listed has none in the answer, not a 0', () => {
    const answer = barcodeAnswerFromYmove({ ...nutella, sodium: null }, '3017620422003');
    expect(answer.nutrition_per_100g).not.toHaveProperty('sodium_g');
  });
});

describe('what the app can read', () => {
  beforeEach(() => {
    mockCall.mockReset();
    mockUsda.mockReset();
    mockUsda.mockResolvedValue({ data: { foods: [] } });
  });

  it('turns a search row into a food with its rating, its sodium in mg and no made-up figures', async () => {
    mockCall.mockResolvedValueOnce({ data: { data: [foodRowFromYmove(bananaUsda)], total: 1 } });
    const { results, failed } = await searchFoodsDetailed('banana ymove rows');
    expect(failed).toBe(false);
    expect(results[0]).toMatchObject({ id: 'u1', name: 'Bananas (raw)', calories: 89, protein: 1.1, carbs: 22.8, fat: 0.3, servingSize: '100g', fiber: 2.5, sugar: 12.1, sodium: 1 });
    expect(results[0].nutritionalScore).toBeTruthy();
    expect(results[0].imageUrl).toBe('https://img.example/banana.jpg');
  });

  it('shows a food YMove sends no sodium for as not listed, and fills it from USDA as it did for the Calorie API', async () => {
    const row = foodRowFromYmove({ ...bananaUsda, id: 'u9', sodium: null, saturatedFat: null });
    mockCall.mockResolvedValueOnce({ data: { data: row } });
    const food0 = await getFoodById('u9');
    expect(food0.sodium).toBeUndefined();
    expect(mockUsda).toHaveBeenCalledWith({ query: 'Bananas (raw)' });
  });

  it('opens one food by its id from { data: row }', async () => {
    mockCall.mockResolvedValueOnce({ data: { data: foodRowFromYmove(nutella) } });
    const food0 = await getFoodById('o1');
    expect(food0).toMatchObject({ id: 'o1', name: 'Nutella', brand: 'Nutella', calories: 539 });
  });

  it('turns a barcode answer into a scanned food, as lib/barcodeFood.js does for the Calorie API\'s', () => {
    const scanned = foodFromBarcode(barcodeAnswerFromYmove(nutella, '3017620422003'), '3017620422003');
    expect(scanned).toMatchObject({ name: 'Nutella', brand: 'Nutella', calories: 539, protein: 6, carbs: 57.3, fat: 30.7, sugar: 56.7, sodium: 30, servingSize: '100g', barcode: '3017620422003' });
    expect(scanned.nutritionalScore).toBeTruthy();
  });
});

describe('the searches as the functions ask them', () => {
  const page = (items, total = items.length) => json({ data: items, pagination: { total } });

  it('asks for 25 foods and gives the rows and the total YMove counts', async () => {
    const fetchFn = jest.fn(async () => page([bananaStaple, bananaUsda], 8729));
    const answer = await searchFoodRows({ query: 'banana', apiKey: KEY, fetchFn });
    expect(fetchFn.mock.calls[0][0]).toBe(`${YMOVE_BASE_URL}/foods?query=banana&pageSize=25`);
    expect(answer.total).toBe(8729);
    expect(answer.data.map((r) => r.id)).toEqual(['u1']);
  });

  it('is null when YMove could not be asked, and no rows when it has nothing', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await searchFoodRows({ query: 'banana', apiKey: KEY, fetchFn: async () => json({}, 500) })).toBeNull();
    expect(await searchFoodRows({ query: 'banana', apiKey: KEY, fetchFn: async () => { throw new Error('offline'); } })).toBeNull();
    expect(await searchFoodRows({ query: 'zzz', apiKey: KEY, fetchFn: async () => page([]) })).toEqual({ data: [], total: 0 });
    jest.restoreAllMocks();
  });

  it('opens one food by its id, as a row', async () => {
    const fetchFn = jest.fn(async () => json({ data: bananaUsda }));
    const answer = await foodRowById({ id: 'u1', apiKey: KEY, fetchFn });
    expect(fetchFn.mock.calls[0][0]).toBe(`${YMOVE_BASE_URL}/foods/u1`);
    expect(answer.data.calories_100g).toBe(89);
  });

  it('opens no food when YMove has none, cannot be asked, or sends one that cannot be a row', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await foodRowById({ id: 'x', apiKey: KEY, fetchFn: async () => json({}, 404) })).toBeNull();
    expect(await foodRowById({ id: 'x', apiKey: KEY, fetchFn: async () => json({ data: emptyProduct }) })).toBeNull();
    expect(await foodRowById({ id: 'x', apiKey: KEY, fetchFn: async () => json({ data: null }) })).toBeNull();
    jest.restoreAllMocks();
  });

  it('looks a barcode up and gives the answer the app reads', async () => {
    const fetchFn = jest.fn(async () => json({ data: nutella }));
    const answer = await barcodeAnswer({ code: ' 3017620422003 ', apiKey: KEY, fetchFn });
    expect(fetchFn.mock.calls[0][0]).toBe(`${YMOVE_BASE_URL}/foods/barcode/3017620422003`);
    expect(answer.found).toBe(true);
    expect(answer.product.name).toBe('Nutella');
  });

  it('says not found for a 404 and for an empty product, and null when YMove could not be asked', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await barcodeAnswer({ code: '041631000564', apiKey: KEY, fetchFn: async () => json({}, 404) })).toEqual({ found: false });
    expect(await barcodeAnswer({ code: '041631000564', apiKey: KEY, fetchFn: async () => json({ data: emptyProduct }) })).toEqual({ found: false });
    expect(await barcodeAnswer({ code: '041631000564', apiKey: KEY, fetchFn: async () => json({}, 500) })).toBeNull();
    jest.restoreAllMocks();
  });

  it('asks YMove nothing for what is not a barcode (a QR code the camera read), and says not found', async () => {
    const fetchFn = jest.fn(async () => json({ data: nutella }));
    for (const code of ['https://example.com/x', 'ABC123', '12345', '123456789012345', '12 34 56', '']) {
      // eslint-disable-next-line no-await-in-loop
      expect(await barcodeAnswer({ code, apiKey: KEY, fetchFn })).toEqual({ found: false });
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('knows a barcode as 6 to 14 digits', () => {
    for (const ok of ['123456', '12345678', '041631000564', '3017620422003', '12345678901234', 123456]) expect(isBarcode(ok)).toBe(true);
    for (const bad of ['12345', '123456789012345', '12345a', '', null, undefined, '1234 5678']) expect(isBarcode(bad)).toBe(false);
  });

  it('ignores the spaces and line ends around a code', () => {
    expect(isBarcode(' 3017620422003 ')).toBe(true);
    expect(isBarcode('\n041631000564\n')).toBe(true);
  });

  it('says not found, and asks YMove nothing, for a very long text such as the address in a QR code', async () => {
    const fetchFn = jest.fn(async () => json({ data: nutella }));
    expect(await barcodeAnswer({ code: `https://example.com/${'x'.repeat(5000)}`, apiKey: KEY, fetchFn })).toEqual({ found: false });
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('asking once more on a 429', () => {
  const answerOf = (status, retryAfter) => ({ ok: status < 400, status, headers: new Headers(retryAfter === undefined ? {} : { 'Retry-After': String(retryAfter) }), json: async () => ({}) });
  const setup = (answers, options = {}) => {
    const sleeps = [];
    const calls = [];
    const fetchFn = async (url, o) => { calls.push([url, o]); return answers.shift(); };
    return { sleeps, calls, fetch: retryingFetch({ fetchFn, sleep: async (ms) => { sleeps.push(ms); }, ...options }) };
  };

  it('gives the answer straight away when YMove does not refuse', async () => {
    const t = setup([answerOf(200)]);
    expect((await t.fetch('u', { a: 1 })).status).toBe(200);
    expect(t.sleeps).toEqual([]);
    expect(t.calls).toEqual([['u', { a: 1 }]]);
  });

  it('does not ask again for any other failure', async () => {
    const t = setup([answerOf(500), answerOf(200)]);
    expect((await t.fetch('u')).status).toBe(500);
    expect(t.calls).toHaveLength(1);
  });

  it('waits 1.2 seconds when YMove does not say and asks the same thing again', async () => {
    const t = setup([answerOf(429), answerOf(200)]);
    expect((await t.fetch('u', { a: 1 })).status).toBe(200);
    expect(t.sleeps).toEqual([1200]);
    expect(t.calls).toEqual([['u', { a: 1 }], ['u', { a: 1 }]]);
  });

  it('waits what Retry-After says, up to 3 seconds, and 0 when it says 0', async () => {
    const a = setup([answerOf(429, 2), answerOf(200)]);
    await a.fetch('u');
    expect(a.sleeps).toEqual([2000]);
    const b = setup([answerOf(429, 60), answerOf(200)]);
    await b.fetch('u');
    expect(b.sleeps).toEqual([3000]);
    const c = setup([answerOf(429, 0), answerOf(200)]);
    await c.fetch('u');
    expect(c.sleeps).toEqual([0]);
    const d = setup([answerOf(429, 'soon'), answerOf(200)]);
    await d.fetch('u');
    expect(d.sleeps).toEqual([1200]);
    const e = setup([answerOf(429, -5), answerOf(200)]);
    await e.fetch('u');
    expect(e.sleeps).toEqual([1200]);
  });

  it('asks once more only: a second 429 is given back', async () => {
    const t = setup([answerOf(429), answerOf(429), answerOf(200)]);
    expect((await t.fetch('u')).status).toBe(429);
    expect(t.calls).toHaveLength(2);
  });

  it('lets a request that cannot be made fail as it does', async () => {
    const t = retryingFetch({ fetchFn: async () => { throw new Error('offline'); }, sleep: async () => {} });
    await expect(t('u')).rejects.toThrow('offline');
  });
});

describe('the three food functions', () => {
  const index = fs.readFileSync(path.join(__dirname, '..', 'functions', 'src', 'index.js'), 'utf8');
  const block = (name) => {
    const start = index.indexOf(`export const ${name} = onCall(`);
    expect(start).toBeGreaterThan(-1);
    const end = index.indexOf('\n});', start);
    expect(end).toBeGreaterThan(start);
    return index.slice(start, end + 4);
  };

  it('come after the secret they name is defined, since the secret is read when the file loads', () => {
    const secretAt = index.indexOf("const YMOVE_API_KEY = defineSecret('YMOVE_API_KEY')");
    expect(secretAt).toBeGreaterThan(-1);
    for (const name of ['searchFoodDatabase', 'getFoodFromDatabase', 'lookupFoodBarcode']) expect(index.indexOf(`export const ${name} = onCall(`)).toBeGreaterThan(secretAt);
    expect(index.indexOf('const FOOD_CALL =')).toBeGreaterThan(secretAt);
  });

  it('hold the YMove key as a secret, limit their instances and their time, and need a signed-in person', () => {
    expect(index).toMatch(/const FOOD_CALL = \{ secrets: \[YMOVE_API_KEY\], region: 'us-central1', maxInstances: 10, timeoutSeconds: 20 \};/);
    for (const name of ['searchFoodDatabase', 'getFoodFromDatabase', 'lookupFoodBarcode']) {
      const body = block(name);
      expect(body).toContain('onCall(FOOD_CALL');
      expect(body).toContain('requireAuth(req.auth);');
      expect(body).toContain('retryingFetch()');
      expect(body).toContain('ymoveFoodKey()');
    }
  });

  it('check what they are asked, and fail with an error the app reads as "could not be reached" or "no such food"', () => {
    expect(block('searchFoodDatabase')).toContain('foodSearchText(req.data?.query)');
    expect(block('searchFoodDatabase')).toContain("throw new HttpsError('invalid-argument', 'query required')");
    expect(block('searchFoodDatabase')).toContain("throw new HttpsError('internal', 'Food search could not be reached')");
    expect(block('getFoodFromDatabase')).toContain("throw new HttpsError('invalid-argument', 'id required')");
    expect(block('getFoodFromDatabase')).toContain('id.length > 120');
    expect(block('getFoodFromDatabase')).toContain("throw new HttpsError('not-found', 'Food could not be loaded')");
    expect(block('lookupFoodBarcode')).toContain("if (!code) throw new HttpsError('invalid-argument', 'barcode required')");
    expect(block('lookupFoodBarcode')).toContain("throw new HttpsError('internal', 'Barcode lookup could not be reached')");
    expect(index).toContain("throw new HttpsError('failed-precondition', 'YMove is not set up on the server')");
  });

  it('answer "not found", not an error, for a scanned text of any length (the app shows "Lookup Failed" for an error)', () => {
    expect(block('lookupFoodBarcode')).not.toMatch(/length\s*[<>]/);
  });

  it('log nothing that was searched for or scanned', () => {
    for (const name of ['searchFoodDatabase', 'getFoodFromDatabase', 'lookupFoodBarcode']) expect(block(name)).not.toMatch(/console\./);
  });

  it('leave the Calorie API functions where they were, until they are removed', () => {
    for (const name of ['searchCalorieApiFoods', 'getCalorieApiFoodById', 'lookupCalorieApiBarcode']) expect(index).toContain(`export const ${name} = onCall(`);
  });
});
