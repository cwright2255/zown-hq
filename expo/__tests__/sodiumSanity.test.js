import { MAX_SODIUM_MG_PER_100G, sodiumPer100g, repairFood, repairFoods, repairMeals } from '../lib/sodiumSanity';
import { completeFigures } from '../lib/completeFigures';

// The Luna Lemon Zest bar: 109.9 mg of sodium in a 48 g bar, so 229 mg in 100 g. The app showed 229,000 mg.
describe('sodiumPer100g', () => {
  it('keeps a sodium a food can hold, a 0 included', () => {
    expect(sodiumPer100g(229)).toBe(229);
    expect(sodiumPer100g(0)).toBe(0);
    expect(sodiumPer100g('654')).toBe(654);
    expect(sodiumPer100g(MAX_SODIUM_MG_PER_100G)).toBe(MAX_SODIUM_MG_PER_100G);
  });

  it('reads a figure more than any food can hold as a slip of 1000: the bar\'s 229,000 is 229', () => {
    expect(sodiumPer100g(229000)).toBe(229);
    expect(sodiumPer100g(MAX_SODIUM_MG_PER_100G + 1)).toBeCloseTo((MAX_SODIUM_MG_PER_100G + 1) / 1000, 6);
  });

  it('leaves out a figure that is impossible even when read again', () => {
    expect(sodiumPer100g(5e9)).toBeUndefined();
  });

  it('says nothing for what is not a figure', () => {
    expect(sodiumPer100g(undefined)).toBeUndefined();
    expect(sodiumPer100g(null)).toBeUndefined();
    expect(sodiumPer100g('')).toBeUndefined();
    expect(sodiumPer100g('lots')).toBeUndefined();
    expect(sodiumPer100g(-3)).toBeUndefined();
  });

  it('is no more than table salt has: 39.34% sodium', () => {
    expect(Math.abs(MAX_SODIUM_MG_PER_100G - (22.99 / 58.44) * 100000)).toBeLessThan(1); // 39,339.5, rounded up
  });
});

describe('completeFigures puts the sodium right, as every path to a food goes through it', () => {
  it('reads the bar\'s 229,000 as 229', () => {
    expect(completeFigures({ carbs: 56.3, fat: 10.4, sodium: 229000 }).sodium).toBe(229);
  });

  it('leaves a sodium a food can hold as it is', () => {
    expect(completeFigures({ carbs: 56.3, fat: 10.4, sodium: 229 }).sodium).toBe(229);
    expect(completeFigures({ carbs: 56.3, fat: 10.4, sodium: 0 }).sodium).toBe(0);
  });

  it('still takes the sodium of a pure fat as 0 when it lists none, and leaves an impossible one out of a food that lists no other', () => {
    expect(completeFigures({ carbs: 0, fat: 100 }).sodium).toBe(0);
    expect(completeFigures({ carbs: 0, fat: 10, sodium: 5e9 }).sodium).toBeUndefined();
  });
});

// How the bar was saved before this: base is one serving (100 g) and the entry holds two of them.
const barEntry = (over = {}) => ({
  id: '1', logId: '1-a', name: 'WHOLE NUTRITION BAR FOR WOMEN, LEMON ZEST', servingSize: '2x 100g', quantity: 2,
  calories: 750, protein: 38, carbs: 113, fat: 0, fiber: 12.4, sugar: 50, sodium: 458000,
  base: { calories: 375, protein: 19, carbs: 56.5, fat: 0, fiber: 6.2, sugar: 25, sodium: 229000, servingSize: '100g' },
  ...over,
});

describe('repairFood: an entry saved with the slip', () => {
  it('puts the bar right: one serving, and the two that were logged', () => {
    const fixed = repairFood(barEntry());
    expect(fixed.base.sodium).toBe(229);
    expect(fixed.sodium).toBe(458);
  });

  it('changes nothing else of the entry', () => {
    const fixed = repairFood(barEntry());
    const { sodium: a, base: { sodium: b, ...baseRest }, ...rest } = fixed;
    const { sodium: c, base: { sodium: d, ...wasBaseRest }, ...wasRest } = barEntry();
    expect(rest).toEqual(wasRest);
    expect(baseRest).toEqual(wasBaseRest);
  });

  it('does not change the entry it was given', () => {
    const entry = barEntry();
    const before = JSON.stringify(entry);
    repairFood(entry);
    expect(JSON.stringify(entry)).toBe(before);
  });

  it('returns the very same entry when its sodium is fine, so nothing is saved again for no reason', () => {
    const fine = barEntry({ sodium: 458, base: { ...barEntry().base, sodium: 229 } });
    expect(repairFood(fine)).toBe(fine);
    const none = barEntry();
    delete none.sodium;
    delete none.base.sodium;
    expect(repairFood(none)).toBe(none);
  });

  it('takes the sodium out of an entry whose figure is impossible either way', () => {
    const fixed = repairFood(barEntry({ sodium: 9e12, base: { ...barEntry().base, sodium: 5e9 } }));
    expect(fixed).not.toHaveProperty('sodium');
    expect(fixed.base).not.toHaveProperty('sodium');
  });

  it('puts right an older entry that kept no base: its own figure is for the servings logged', () => {
    const old = barEntry();
    delete old.base;
    expect(repairFood(old).sodium).toBe(458);
    expect(repairFood({ ...old, quantity: undefined, servingSize: '100g', sodium: 229000 }).sodium).toBe(229);
  });

  it('puts right a recent or favourite food, which is one serving of 100 g', () => {
    expect(repairFood({ id: '1', name: 'Bar', servingSize: '100g', calories: 375, sodium: 229000 }).sodium).toBe(229);
  });

  it('does not touch a food whose serving it cannot weigh: a figure it cannot call impossible stays', () => {
    const custom = { id: 'c1', name: 'My bar', servingSize: '1 bar', calories: 190, sodium: 85 };
    expect(repairFood(custom)).toBe(custom);
  });

  it('holds a serving weighed in grams to the limit for that weight, and never below the limit for 100 g', () => {
    // 20 000 mg in 100 g is possible (a salty seasoning); in 500 g, 150 000 mg is not, but 100 000 is.
    const seasoning = { id: 's', name: 'Seasoning', servingSize: '500g', sodium: 100000 };
    expect(repairFood(seasoning)).toBe(seasoning);
    expect(repairFood({ ...seasoning, sodium: 229000 }).sodium).toBe(229);
    expect(repairFood({ id: 't', name: 'Tiny', servingSize: '10g', sodium: 229000 }).sodium).toBe(229);
    // The figures of a saved food are per 100 g whatever its serving says, so a small serving is not held to less than that: 20 000 mg stays.
    const small = { id: 'x', name: 'Soy seasoning', servingSize: '10g', sodium: 20000 };
    expect(repairFood(small)).toBe(small);
    const smallBase = { id: 'y', name: 'Soy seasoning', servingSize: '30g', quantity: 2, sodium: 40000, base: { servingSize: '30g', sodium: 20000 } };
    expect(repairFood(smallBase)).toBe(smallBase);
  });

  it('passes on what is not a food', () => {
    expect(repairFood(null)).toBeNull();
    expect(repairFood(undefined)).toBeUndefined();
    expect(repairFood('x')).toBe('x');
  });
});

describe('repairFoods and repairMeals', () => {
  it('put each food right and give back the same list when none needed it', () => {
    const fine = { id: 'a', name: 'Apple', servingSize: '100g', sodium: 1 };
    const list = [fine, barEntry()];
    const fixed = repairFoods(list);
    expect(fixed[0]).toBe(fine);
    expect(fixed[1].sodium).toBe(458);
    const same = [fine];
    expect(repairFoods(same)).toBe(same);
    expect(repairFoods(undefined)).toBeUndefined();
  });

  it('put right the foods in each meal of the diary', () => {
    const lunch = { id: 'lunch', name: 'Lunch', date: '2026-12-01', foods: [barEntry()] };
    const dinner = { id: 'dinner', name: 'Dinner', date: '2026-12-01', foods: [{ id: 'a', name: 'Apple', servingSize: '100g', sodium: 1 }] };
    const fixed = repairMeals([lunch, dinner]);
    expect(fixed[0].foods[0].sodium).toBe(458);
    expect(fixed[1]).toBe(dinner);
    const clean = [dinner];
    expect(repairMeals(clean)).toBe(clean);
    expect(repairMeals(undefined)).toBeUndefined();
    expect(repairMeals([null, { id: 'x' }])).toEqual([null, { id: 'x' }]);
  });
});
