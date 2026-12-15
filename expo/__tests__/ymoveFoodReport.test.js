// The YMove food check (functions/scripts/ymoveFoodCheck.js): the parts that need no network, in functions/scripts/ymoveFoodReport.js. It answers, before
// the app's food search, barcode scan and recipes are moved to YMove, what YMove really sends for foods people log and scan.
import {
  DEFAULT_FOODS, DEFAULT_BARCODES, DEFAULT_RECIPE_SEARCHES, RATING_FIGURES, per100g, describeFood, missingFigures, runAll,
  formatFoods, formatBarcodes, formatRecipes, formatUsage,
} from '../functions/scripts/ymoveFoodReport';

const chicken = {
  id: 'f1', shortName: 'Chicken Breast', displayName: 'Chicken Breast (grilled, lean)', brand: null, servingSize: 100, servingDescription: '100g',
  calories: 165, protein: 31, fat: 3.6, carbs: 0, fiber: 0, sugar: 0, sodium: 74, saturatedFat: 1, source: 'usda',
};

describe('what the check tries', () => {
  it('is forty foods, four barcodes and seven recipe searches, with no repeats', () => {
    expect(DEFAULT_FOODS).toHaveLength(40);
    expect(new Set(DEFAULT_FOODS.map((f) => f.toLowerCase())).size).toBe(40);
    expect(DEFAULT_BARCODES).toHaveLength(4);
    expect(DEFAULT_BARCODES.every((c) => /^\d{8,14}$/.test(c))).toBe(true);
    expect(DEFAULT_RECIPE_SEARCHES).toHaveLength(7);
    expect(DEFAULT_RECIPE_SEARCHES.every((s) => s.label && (s.query || s.filters))).toBe(true);
  });

  it('includes the lunch that was typed to the Coach, and the figures the rating needs', () => {
    expect(DEFAULT_FOODS).toContain('pork street tacos');
    expect(RATING_FIGURES).toEqual(expect.arrayContaining(['calories', 'protein', 'fat', 'carbs', 'fiber', 'sugar', 'sodium', 'saturatedFat']));
  });
});

describe('one food', () => {
  it('has its figures per 100 g worked out from the serving weight', () => {
    expect(per100g({ servingSize: 50, calories: 100, protein: 5, fat: 2, carbs: 20 })).toEqual({ calories: 200, protein: 10, fat: 4, carbs: 40 });
    expect(per100g(chicken)).toEqual({ calories: 165, protein: 31, fat: 3.6, carbs: 0 });
  });

  it('has no figures per 100 g when the serving weight is not known, and a figure not sent stays not sent', () => {
    expect(per100g({ calories: 100 })).toBeNull();
    expect(per100g({ servingSize: 0, calories: 100 })).toBeNull();
    expect(per100g({ servingSize: -50, calories: 100 })).toBeNull();
    expect(per100g({ servingSize: 'x', calories: 100 })).toBeNull();
    expect(per100g(null)).toBeNull();
    expect(per100g({ servingSize: 200, calories: 100, protein: null })).toEqual({ calories: 50, protein: null, fat: null, carbs: null });
  });

  it('is described in a line: name, brand, serving, figures per serving and per 100 g, and the source', () => {
    expect(describeFood(chicken)).toBe('Chicken Breast (grilled, lean) | 100g | 165 kcal, P 31 F 3.6 C 0 | per 100 g: 165 kcal, P 31 F 3.6 C 0 | usda');
    expect(describeFood({ ...chicken, brand: 'Perdue', servingSize: 85, servingDescription: '3 oz', calories: 140, protein: 26, fat: 3, carbs: 0 }))
      .toBe('Chicken Breast (grilled, lean) [Perdue] | 3 oz | 140 kcal, P 26 F 3 C 0 | per 100 g: 164.7 kcal, P 30.6 F 3.5 C 0 | usda');
  });

  it('is described with a ? for every figure that was not sent, and with whatever name there is', () => {
    expect(describeFood({ name: 'RAW ENTRY', servingSize: 30 })).toBe('RAW ENTRY | 30 g | ? kcal, P ? F ? C ? | per 100 g: ? kcal, P ? F ? C ? | ?');
    expect(describeFood({ shortName: 'Short' })).toBe('Short | serving ? | ? kcal, P ? F ? C ? | per 100 g: ? | ?');
    expect(describeFood({})).toContain('(no name)');
    expect(describeFood(null)).toContain('(no name)');
  });

  it('lists the rating figures it does not send, and a zero is sent', () => {
    expect(missingFigures(chicken)).toEqual([]);
    expect(missingFigures({ ...chicken, sodium: null, saturatedFat: undefined, fiber: '' })).toEqual(['fiber', 'sodium', 'saturatedFat']);
    expect(missingFigures({ calories: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, sugar: 0, sodium: 0, saturatedFat: 0 })).toEqual([]);
    expect(missingFigures(null)).toEqual(RATING_FIGURES);
  });
});

describe('asking everything', () => {
  it('keeps the answers in the order of what was asked, whichever comes first, and asks each once', async () => {
    const task = jest.fn((item) => new Promise((resolve) => setTimeout(() => resolve({ item }), item === 'a' ? 20 : 1)));
    const results = await runAll({ items: ['a', 'b', 'c', 'd'], task, concurrency: 2 });
    expect(results.map((r) => r.item)).toEqual(['a', 'b', 'c', 'd']);
    expect(results.every((r) => r.asked)).toBe(true);
    expect(task).toHaveBeenCalledTimes(4);
  });

  it('asks no more than `concurrency` at once', async () => {
    let running = 0;
    let most = 0;
    const task = async () => { running += 1; most = Math.max(most, running); await new Promise((r) => setTimeout(r, 2)); running -= 1; return {}; };
    await runAll({ items: Array.from({ length: 12 }, (_, i) => i), task, concurrency: 3 });
    expect(most).toBe(3);
  });

  it('counts an item YMove could not be asked about (null) as not asked, and an empty answer as asked', async () => {
    const results = await runAll({ items: ['a', 'b', 'c'], task: async (i) => (i === 'b' ? null : { items: [] }), concurrency: 1 });
    expect(results.map((r) => r.asked)).toEqual([true, false, true]);
  });

  it('counts a task that gave nothing at all (undefined) as not asked as well', async () => {
    const results = await runAll({ items: ['a', 'b'], task: async (i) => (i === 'a' ? undefined : {}), concurrency: 1 });
    expect(results.map((r) => r.asked)).toEqual([false, true]);
  });

  it('gives up after several failures in a row, since a wrong key fails every request, and says the rest were not asked', async () => {
    const task = jest.fn(async () => null);
    const items = Array.from({ length: 30 }, (_, i) => `n${i}`);
    const results = await runAll({ items, task, concurrency: 1, giveUpAfter: 5 });
    expect(task).toHaveBeenCalledTimes(5);
    expect(results).toHaveLength(30);
    expect(results.every((r) => !r.asked)).toBe(true);
  });

  it('does not give up when the failures are not in a row', async () => {
    let n = 0;
    const task = jest.fn(async () => { n += 1; return n % 2 === 0 ? null : {}; });
    const results = await runAll({ items: Array.from({ length: 12 }, (_, i) => i), task, concurrency: 1, giveUpAfter: 3 });
    expect(task).toHaveBeenCalledTimes(12);
    expect(results.filter((r) => !r.asked)).toHaveLength(6);
  });
});

describe('the foods report', () => {
  const answered = (item, items, total = items.length) => ({ item, asked: true, value: { items, total } });

  it('starts with how many searches were answered, how many had a result, which had none, and which figures the first results leave out', () => {
    const lines = formatFoods([
      answered('chicken breast', [chicken, { ...chicken, id: 'f2' }], 57),
      answered('tofu', [{ ...chicken, id: 'f3', sodium: null, saturatedFat: null }]),
      answered('zzzz', []),
    ]);
    expect(lines[0]).toBe('FOODS: 3 of 3 searches answered.');
    expect(lines[1]).toBe('  2 of 3 had a first result; no foods at all for: zzzz.');
    expect(lines[2]).toBe('  First results missing a figure (of 2): calories 0, protein 0, fat 0, carbs 0, fiber 0, sugar 0, sodium 1, saturatedFat 1.');
    expect(lines[3]).toContain('sodium and saturated fat');
  });

  it('shows each search with its total and its first three foods, and "nothing" for none', () => {
    const text = formatFoods([
      answered('chicken breast', [chicken, { ...chicken, id: 'f2', displayName: 'Two' }, { ...chicken, id: 'f3', displayName: 'Three' }, { ...chicken, id: 'f4', displayName: 'Four' }], 57),
      answered('zzzz', []),
    ]).join('\n');
    expect(text).toContain('> chicken breast  (57 foods)');
    expect(text).toContain('    Chicken Breast (grilled, lean) | 100g');
    expect(text).toContain('    Three | 100g');
    expect(text).not.toContain('Four |');
    expect(text).toContain('> zzzz  (0 foods)\n    nothing');
  });

  it('says plainly when nothing was answered, and which searches were not asked', () => {
    const none = formatFoods([{ item: 'a', asked: false }, { item: 'b', asked: false }]);
    expect(none[0]).toBe('FOODS: 0 of 2 searches answered.');
    expect(none.join('\n')).toContain('YMove did not answer');
    const some = formatFoods([answered('a', [chicken]), { item: 'b', asked: false }]).join('\n');
    expect(some).toContain('FOODS: 1 of 2 searches answered.');
    expect(some).toContain('> b: NOT ASKED');
  });
});

describe('the barcodes report', () => {
  it('counts the products found, says which had none, and lists what a found one is missing', () => {
    const lines = formatBarcodes([
      { item: '1', asked: true, value: { found: true, food: chicken } },
      { item: '2', asked: true, value: { found: false } },
      { item: '3', asked: true, value: { found: true, food: { ...chicken, sodium: null } } },
      { item: '4', asked: false },
    ]);
    expect(lines[0]).toBe('BARCODES: 2 found of 3 asked (1 not asked).');
    expect(lines[1]).toBe(`  1: ${describeFood(chicken)}`);
    expect(lines[2]).toBe('  2: no such product');
    expect(lines[3]).toContain('(missing: sodium)');
    expect(lines[4]).toBe('  4: NOT ASKED');
  });
});

describe('the recipes report', () => {
  const found = (label, items, total) => ({ item: { label }, asked: true, value: { items, total } });
  const recipe = { id: 'r1', title: 'Chicken Bowl', calories: 450, protein: 40, carbs: 30, fat: 12, prepTimeMin: 10, cookTimeMin: 20, imageUrl: 'https://x/y.jpg' };

  it('shows each search with its total and its first recipes: figures per serving, the time and whether there is a picture', () => {
    const text = formatRecipes([found('chicken', [recipe, { ...recipe, title: 'No Pic', imageUrl: null, prepTimeMin: null, cookTimeMin: null }], 120), found('none', [], 0)]).join('\n');
    expect(text).toContain('RECIPES: 2 of 2 searches answered.');
    expect(text).toContain('> chicken  (120 recipes)');
    expect(text).toContain('    Chicken Bowl | 450 kcal, P 40 C 30 F 12 per serving | 30 min | picture');
    expect(text).toContain('    No Pic | 450 kcal, P 40 C 30 F 12 per serving | ? min | no picture');
    expect(text).toContain('> none  (0 recipes)\n    nothing');
  });

  it('says what one recipe whole holds: ingredients (and how many have a weight), steps, servings', () => {
    const detail = { title: 'Chicken Bowl', servings: 2, ingredients: [{ name: 'chicken', gramsEquivalent: 200 }, { name: 'rice' }], instructions: ['a', 'b', 'c'] };
    expect(formatRecipes([found('x', [recipe], 1)], detail).join('\n'))
      .toContain('One recipe whole ("Chicken Bowl"): 2 ingredients (1 with a weight in grams), 3 steps, 2 servings.');
    expect(formatRecipes([found('x', [recipe], 1)], { title: 'Bare' }).join('\n')).toContain('0 ingredients (0 with a weight in grams), 0 steps, ? servings.');
    expect(formatRecipes([found('x', [recipe], 1)], null).join('\n')).not.toContain('One recipe whole');
  });

  it('lists the searches not asked', () => {
    expect(formatRecipes([{ item: { label: 'vegan dinner' }, asked: false }]).join('\n')).toContain('> vegan dinner: NOT ASKED');
  });
});

describe('the usage report', () => {
  it('shows what YMove says about the account, as it sends it, and leaves out anything that looks like a key', () => {
    const text = formatUsage({ plan: 'pro', monthlyExercisesUsed: 3, monthlyExerciseLimit: 350, apiKey: 'ym_secret_key_value', nested: { key: 'YM_other' } }).join('\n');
    expect(text).toContain('"plan": "pro"');
    expect(text).toContain('"monthlyExerciseLimit": 350');
    expect(text).not.toContain('ym_secret_key_value');
    expect(text).not.toContain('YM_other');
    expect(text).toContain('(left out)');
  });

  it('says so when YMove did not answer', () => {
    expect(formatUsage(null)).toEqual(['USAGE: YMove did not answer.']);
  });
});
