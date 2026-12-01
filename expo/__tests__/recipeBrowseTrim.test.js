import { trimBrowseResult, trimBrowseResults } from '../functions/src/recipeBrowseTrim';
import { mapBrowseResult } from '../lib/recipePicks';

// A recipe the way Spoonacular's complexSearch sends it with addRecipeInformation and addRecipeNutrition on: every field the
// tab reads, and the large amount it does not (the summary, the steps with their equipment, every nutrient of the recipe and of
// each ingredient, the flavonoids, the wine pairings).
const NUTRIENT_NAMES = [
  'Calories', 'Fat', 'Saturated Fat', 'Carbohydrates', 'Net Carbohydrates', 'Sugar', 'Cholesterol', 'Sodium', 'Alcohol', 'Protein',
  'Vitamin A', 'Vitamin B1', 'Vitamin B2', 'Vitamin B3', 'Vitamin B5', 'Vitamin B6', 'Vitamin B12', 'Vitamin C', 'Vitamin D', 'Vitamin E',
  'Vitamin K', 'Folate', 'Calcium', 'Copper', 'Fiber', 'Iodine', 'Iron', 'Magnesium', 'Manganese', 'Phosphorus', 'Potassium', 'Zinc',
];
const nutrient = (name, i) => ({ name, amount: name === 'Calories' ? 585.4 : 3.5 + i, unit: name === 'Calories' ? 'kcal' : 'g', percentOfDailyNeeds: 12.5 });
const bigRecipe = (id) => ({
  id,
  title: 'Juicy & Tender Pork Loin Roast',
  image: `https://img.spoonacular.com/recipes/${id}-312x231.jpg`,
  imageType: 'jpg',
  readyInMinutes: 45,
  preparationMinutes: 10,
  cookingMinutes: 35,
  healthScore: 100,
  aggregateLikes: 4211,
  servings: 6,
  pricePerServing: 140.2,
  sourceName: 'Foodista',
  sourceUrl: 'https://example.com/pork',
  spoonacularSourceUrl: 'https://spoonacular.com/pork',
  summary: '<b>Juicy &amp; Tender Pork Loin Roast</b> is a main course. '.repeat(40),
  vegetarian: false, vegan: false, glutenFree: true, dairyFree: true, veryHealthy: true, cheap: false, popular: true,
  dishTypes: ['lunch', 'main course', 'main dish', 'dinner'],
  cuisines: ['American'],
  diets: ['gluten free', 'dairy free'],
  occasions: [],
  winePairing: { pairedWines: ['pinot noir'], pairingText: 'Pinot Noir goes well with pork. '.repeat(10) },
  analyzedInstructions: [{ name: '', steps: Array.from({ length: 8 }, (_, n) => ({ number: n + 1, step: `Step ${n + 1}. `.repeat(12), ingredients: [{ id: n, name: 'pork', image: 'pork.png' }], equipment: [{ id: n, name: 'oven', image: 'oven.png' }] })) }],
  nutrition: {
    nutrients: NUTRIENT_NAMES.map(nutrient),
    properties: [{ name: 'Glycemic Index', amount: 40, unit: '' }, { name: 'Glycemic Load', amount: 3, unit: '' }],
    flavonoids: Array.from({ length: 25 }, (_, n) => ({ name: `Flavonoid ${n}`, amount: 0.5, unit: 'mg' })),
    ingredients: Array.from({ length: 12 }, (_, n) => ({ id: n, name: `ingredient ${n}`, amount: 1, unit: 'cup', nutrients: NUTRIENT_NAMES.map(nutrient) })),
    caloricBreakdown: { percentProtein: 52, percentFat: 43, percentCarbs: 5 },
    weightPerServing: { amount: 200, unit: 'g' },
  },
});
// An ingredient search (fillIngredients) also sends which of the person's ingredients the recipe uses and what else it needs.
const kitchenRecipe = (id) => ({
  ...bigRecipe(id),
  usedIngredientCount: 2,
  missedIngredientCount: 3,
  usedIngredients: [{ id: 1, name: 'chicken', original: '2 chicken breasts', amount: 2, unit: '', aisle: 'Meat', image: 'c.png', meta: [] }, { id: 2, original: 'cooked rice' }],
  missedIngredients: [{ id: 3, name: 'garlic', original: '3 cloves garlic', amount: 3, unit: 'cloves', aisle: 'Produce', image: 'g.png' }],
  unusedIngredients: [{ id: 9, name: 'spinach' }],
});

describe('trimBrowseResult', () => {
  it('keeps what the Recipes tab reads and nothing else', () => {
    const out = trimBrowseResult(bigRecipe(7));
    expect(Object.keys(out).sort()).toEqual([
      'aggregateLikes', 'cuisines', 'dishTypes', 'healthScore', 'id', 'image', 'nutrition', 'readyInMinutes', 'servings', 'title',
    ]);
    expect(out).toMatchObject({
      id: 7, title: 'Juicy & Tender Pork Loin Roast', image: 'https://img.spoonacular.com/recipes/7-312x231.jpg',
      readyInMinutes: 45, healthScore: 100, aggregateLikes: 4211, servings: 6, dishTypes: ['lunch', 'main course', 'main dish', 'dinner'], cuisines: ['American'],
    });
  });

  it('keeps the four nutrients the tab shows and ranks by, named as Spoonacular names them', () => {
    const { nutrition } = trimBrowseResult(bigRecipe(7));
    expect(Object.keys(nutrition)).toEqual(['nutrients']);
    expect(nutrition.nutrients.map((n) => n.name).sort()).toEqual(['Calories', 'Carbohydrates', 'Fat', 'Protein']);
    expect(nutrition.nutrients.find((n) => n.name === 'Calories')).toEqual({ name: 'Calories', amount: 585.4, unit: 'kcal' });
  });

  it('keeps the ingredients of an ingredient search by name and as written, and nothing more of them', () => {
    const out = trimBrowseResult(kitchenRecipe(8));
    expect(out.usedIngredients).toEqual([{ name: 'chicken', original: '2 chicken breasts' }, { name: undefined, original: 'cooked rice' }]);
    expect(out.missedIngredients).toEqual([{ name: 'garlic', original: '3 cloves garlic' }]);
    expect(out).not.toHaveProperty('unusedIngredients');
    expect(out).not.toHaveProperty('usedIngredientCount');
  });

  it('has no ingredient lists when the search sent none', () => {
    const out = trimBrowseResult(bigRecipe(7));
    expect(out).not.toHaveProperty('usedIngredients');
    expect(out).not.toHaveProperty('missedIngredients');
  });

  it('leaves out what is not there rather than inventing it', () => {
    expect(trimBrowseResult({ id: 5, title: 'Plain' })).toEqual({
      id: 5, title: 'Plain', image: undefined, readyInMinutes: undefined, healthScore: undefined, aggregateLikes: undefined,
      servings: undefined, dishTypes: undefined, cuisines: undefined,
    });
    expect(trimBrowseResult({ id: 5, nutrition: {} })).not.toHaveProperty('nutrition');
    expect(trimBrowseResult({ id: 5, nutrition: { nutrients: 'x' } })).not.toHaveProperty('nutrition');
  });

  it('drops entries in the lists that are not objects, and passes on what is not a recipe as it is', () => {
    expect(trimBrowseResult({ id: 1, nutrition: { nutrients: [null, 'x', { name: 'Fat', amount: 2, unit: 'g' }] }, usedIngredients: [null, { name: 'a' }] }))
      .toMatchObject({ nutrition: { nutrients: [{ name: 'Fat', amount: 2, unit: 'g' }] }, usedIngredients: [{ name: 'a' }] });
    expect(trimBrowseResult(null)).toBeNull();
    expect(trimBrowseResult(undefined)).toBeUndefined();
    expect(trimBrowseResult('x')).toBe('x');
    expect(trimBrowseResult(3)).toBe(3);
  });

  it('is a fraction of the size of the whole recipe', () => {
    const whole = JSON.stringify(bigRecipe(7)).length;
    const trimmed = JSON.stringify(trimBrowseResult(bigRecipe(7))).length;
    expect(trimmed).toBeLessThan(whole / 15);
  });

  it('does not change the recipe it was given', () => {
    const recipe = kitchenRecipe(9);
    const before = JSON.stringify(recipe);
    trimBrowseResult(recipe);
    expect(JSON.stringify(recipe)).toBe(before);
  });
});

describe('the app reads a trimmed recipe exactly as it read the whole one', () => {
  it.each([
    ['a browse result', bigRecipe(7)],
    ['an ingredient search result', kitchenRecipe(8)],
    ['a result with no nutrition', { ...bigRecipe(9), nutrition: undefined }],
    ['a result with no time, no likes and no cuisines', { ...bigRecipe(10), readyInMinutes: undefined, aggregateLikes: undefined, cuisines: [], dishTypes: undefined }],
    ['a result with text where numbers are expected', { ...bigRecipe(11), healthScore: '82', servings: '4', readyInMinutes: 'soon' }],
  ])('for %s', (_, recipe) => {
    expect(mapBrowseResult(trimBrowseResult(recipe))).toEqual(mapBrowseResult(recipe));
    expect(mapBrowseResult(trimBrowseResult(recipe))).not.toBeNull();
  });

  it('gives the figures the card shows', () => {
    expect(mapBrowseResult(trimBrowseResult(bigRecipe(7)))).toMatchObject({
      id: '7', name: 'Juicy & Tender Pork Loin Roast', cal: '585 cal', time: '45 min', calories: 585.4, healthScore: 100, likes: 4211, servings: 6,
      dishTypes: ['lunch', 'main course', 'main dish', 'dinner'], cuisines: ['american'],
    });
    expect(mapBrowseResult(trimBrowseResult(kitchenRecipe(8)))).toMatchObject({ usedNames: ['chicken', 'cooked rice'], missedNames: ['garlic'] });
  });
});

describe('trimBrowseResults', () => {
  it('trims each recipe of a list, in order', () => {
    expect(trimBrowseResults([bigRecipe(1), bigRecipe(2)]).map((r) => r.id)).toEqual([1, 2]);
  });

  it('gives an empty list for anything that is not a list', () => {
    expect(trimBrowseResults(undefined)).toEqual([]);
    expect(trimBrowseResults(null)).toEqual([]);
    expect(trimBrowseResults({ id: 1 })).toEqual([]);
    expect(trimBrowseResults([])).toEqual([]);
  });
});
