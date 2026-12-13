// The picture beside an ingredient (lib/foodIcons.js): which one an ingredient gets, and that nothing gets an empty one.
import { FALLBACK_FOOD_ICON, FOOD_ICON_RULES, foodIconFor, hasFoodIcon } from '../lib/foodIcons';

describe('the picture for an ingredient', () => {
  it.each([
    ['chicken breast', '🍗'], ['ground turkey', '🍗'], ['bacon', '🥓'], ['ground beef', '🥩'], ['salmon fillet', '🐟'], ['shrimp', '🍤'],
    ['eggs', '🥚'], ['milk', '🥛'], ['plain yogurt', '🥛'], ['cheddar cheese', '🧀'], ['unsalted butter', '🧈'],
    ['garlic', '🧄'], ['yellow onion', '🧅'], ['carrots', '🥕'], ['tomatoes', '🍅'], ['broccoli', '🥦'], ['baby spinach', '🥬'],
    ['potatoes', '🥔'], ['sweet potato', '🍠'], ['mushrooms', '🍄'], ['avocado', '🥑'], ['zucchini', '🥒'], ['corn', '🌽'],
    ['lemon juice', '🍋'], ['orange zest', '🍊'], ['banana', '🍌'], ['strawberries', '🍓'], ['blueberries', '🍇'], ['apple', '🍎'],
    ['rice', '🍚'], ['spaghetti', '🍝'], ['sourdough bread', '🍞'], ['flour tortillas', '🌮'], ['all-purpose flour', '🌾'], ['rolled oats', '🌾'],
    ['almonds', '🥜'], ['chia seeds', '🥜'], ['olive oil', '🫒'], ['honey', '🍯'], ['brown sugar', '🍬'], ['vanilla extract', '🍦'],
    ['salt', '🧂'], ['cumin', '🧂'], ['fresh basil', '🌿'], ['ginger', '🌿'], ['chili powder', '🌶️'], ['coffee', '☕'], ['green tea', '🍵'],
    ['red wine', '🍷'], ['water', '💧'], ['whey protein powder', '🥤'], ['black beans', '🥫'], ['chickpeas', '🥫'], ['tofu', '🌱'],
  ])('gives %s %s', (name, icon) => {
    expect(foodIconFor(name)).toBe(icon);
  });

  it('gives the lines of a real recipe the picture of the food in them, whatever the amounts and notes say', () => {
    expect(foodIconFor('500 g / 1 lb chicken breast, boneless and skinless (2 pieces)')).toBe('🍗');
    expect(foodIconFor('Salt and pepper')).toBe('🧂');
    expect(foodIconFor('1/4 cup flour (Note 1)')).toBe('🌾');
    expect(foodIconFor('3 1/2 tbsp (50 g) unsalted butter (or 2 1/2 tbsp olive oil)')).toBe('🧈');
    expect(foodIconFor('2 garlic cloves, minced')).toBe('🧄');
    expect(foodIconFor('1 1/2 tbsp apple cider vinegar (or white or other clear vinegar)')).toBe('🥫');
    expect(foodIconFor('1 tbsp soy sauce, light or all purpose (Note 2)')).toBe('🥫');
    expect(foodIconFor('1/3 cup honey (or maple syrup)')).toBe('🍯');
  });

  it('lets the more specific food win over the plain word in it', () => {
    expect(foodIconFor('peanut butter')).toBe('🥜');
    expect(foodIconFor('apple cider vinegar')).toBe('🥫');
    expect(foodIconFor('chicken broth')).toBe('🥣');
    expect(foodIconFor('coconut milk')).toBe('🥥');
    expect(foodIconFor('cream cheese')).toBe('🧀');
    expect(foodIconFor('ice cream')).toBe('🍦');
    expect(foodIconFor('tomato paste')).toBe('🥫');
    expect(foodIconFor('sesame oil')).toBe('🫒');
    expect(foodIconFor('egg noodles')).toBe('🍝');
    expect(foodIconFor('rice noodles')).toBe('🍝');
    expect(foodIconFor('vanilla protein powder')).toBe('🥤');
    expect(foodIconFor('corn starch')).toBe('🌾');
    expect(foodIconFor('green beans')).toBe('🌱');
    expect(foodIconFor('garlic cloves')).toBe('🧄');
    expect(foodIconFor('ground cloves')).toBe('🧂');
  });

  it('tells a pepper you cook from the pepper you season with', () => {
    expect(foodIconFor('bell peppers')).toBe('🌶️');
    expect(foodIconFor('red pepper flakes')).toBe('🌶️');
    expect(foodIconFor('black pepper')).toBe('🧂');
    expect(foodIconFor('pepper jack cheese')).toBe('🧀');
  });

  it('does not take a word for one it only contains', () => {
    expect(foodIconFor('unsalted butter')).toBe('🧈'); // not salt
    expect(foodIconFor('eggplant')).toBe('🍆'); // not egg
    expect(foodIconFor('buttermilk')).toBe('🥛'); // not butter
    expect(foodIconFor('butternut squash')).toBe('🎃'); // not butter
    expect(foodIconFor('spice rub')).toBe('🧂'); // not rice or ice
    expect(foodIconFor('teaspoon of sugar')).toBe('🍬'); // not tea
    expect(foodIconFor('hamburger')).toBe(FALLBACK_FOOD_ICON); // not ham
  });

  it('reads capital letters, accents, punctuation and plurals', () => {
    expect(foodIconFor('JALAPEÑO, minced')).toBe('🌶️');
    expect(foodIconFor('Tomatoes (diced)')).toBe('🍅');
    expect(foodIconFor('2-3 Peaches')).toBe('🍑');
    expect(foodIconFor('anchovies')).toBe('🐟');
    expect(foodIconFor('bay leaves')).toBe('🌿');
    expect(foodIconFor('cherries')).toBe('🍒');
  });

  it('takes an ingredient object as well as text', () => {
    expect(foodIconFor({ name: 'turkey', amount: 1, unit: 'lb' })).toBe('🍗');
    expect(foodIconFor({ ingredient: 'milk', amount: 1.5, unit: 'cup' })).toBe('🥛');
    expect(foodIconFor({ text: '2 eggs' })).toBe('🥚');
  });

  it('gives the plain spoon to what it does not know, and never leaves a blank', () => {
    for (const input of ['baking powder', 'xanthan gum', '', '   ', null, undefined, {}, { name: null }, 42, true, [], '1/2 cup']) {
      expect(foodIconFor(input)).toBe(FALLBACK_FOOD_ICON);
    }
    expect(FALLBACK_FOOD_ICON).toBe('🥄');
  });

  it('says whether an ingredient got a picture of its own', () => {
    expect(hasFoodIcon('garlic')).toBe(true);
    expect(hasFoodIcon('baking powder')).toBe(false);
    expect(hasFoodIcon(null)).toBe(false);
  });
});

describe('the list of pictures', () => {
  const entries = FOOD_ICON_RULES.flatMap(([icon, words]) => words.map((word) => [word, icon]));

  it('has a picture and some words in every rule', () => {
    expect(FOOD_ICON_RULES.length).toBeGreaterThan(40);
    for (const [icon, words] of FOOD_ICON_RULES) {
      expect(typeof icon).toBe('string');
      expect(icon.length).toBeGreaterThan(0);
      expect(words.length).toBeGreaterThan(0);
    }
  });

  it('lists every word in lower case, with single spaces, once', () => {
    const seen = new Set();
    for (const [word] of entries) {
      expect(word).toBe(word.toLowerCase().trim().replace(/\s+/g, ' '));
      expect(seen.has(word)).toBe(false);
      seen.add(word);
    }
  });

  it('gives each listed word its own rule\'s picture, so no word is hidden behind an earlier rule', () => {
    const hidden = entries.filter(([word, icon]) => foodIconFor(word) !== icon).map(([word]) => word);
    expect(hidden).toEqual([]);
  });

  it('gives each listed word its picture in the plural too', () => {
    const wrong = entries
      .filter(([word]) => !/(?:s|x|z|ch|sh|y)$/.test(word))
      .filter(([word, icon]) => foodIconFor(`${word}s`) !== icon)
      .map(([word]) => word);
    expect(wrong).toEqual([]);
  });
});
