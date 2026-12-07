// lib/sodiumSanity.js
//
// A guard for one mistake the food services make: sodium sent in a unit its label does not say. Sodium is in mg in the app. The
// Luna Lemon Zest bar's record has 229 mg per 100 g (the label: 109.9 mg in a 48 g bar), and the app showed 229,000 mg, exactly
// 1000 times too much: a figure in mg read as grams (a "sodium_g" field or a nutrient listed in g that already held mg) and then
// turned into mg. Nothing in the figure itself says so, but a food cannot hold more sodium than salt does.
//
// Table salt is 39.34% sodium (22.99 of its 58.44 g/mol), so no food has more than 39,340 mg of sodium in 100 g. Past that the
// figure is a slip of 1000: it is read again as the 1000th of itself. When even that is more than a food could hold, it is not a
// sodium figure and is left out (unlisted), which the rating and the day's totals already handle.
//
// This cannot see a slip that lands under the limit (a food with 22 mg per 100 g listed as 22 g would read as 22,000 mg, and that
// is possible for salt); lib/barcodeFood.js checks a listed sodium against the listed salt for that. And an entry already in
// the diary from before this guard is put right by repairFood and repairFoods, when the diary is loaded.

import { amount } from './foodRating';

/** The most sodium any food has per 100 g: that of pure table salt, in mg. */
export const MAX_SODIUM_MG_PER_100G = 39340;

/** Sodium in mg per 100 g from a figure that should be in mg: as it is, or a 1000th of it when it is more than a food can hold, or undefined. */
export function sodiumPer100g(value) {
  const mg = amount(value);
  if (mg === undefined || mg <= MAX_SODIUM_MG_PER_100G) return mg;
  const slipped = mg / 1000;
  return slipped <= MAX_SODIUM_MG_PER_100G ? slipped : undefined;
}

// The most sodium a saved serving could hold: the 100 g limit, and for a serving weighed in grams that is more than 100 g,
// that much more. The foods the services give (and so the ones saved) have their figures per 100 g under any label,
// so a serving is never held to less than the limit for 100 g.
function servingLimit(servingSize) {
  const grams = /^\s*(\d+(?:\.\d+)?)\s*g\s*$/i.exec(String(servingSize ?? ''));
  const weight = grams ? Math.max(Number(grams[1]), 100) : 100;
  return (MAX_SODIUM_MG_PER_100G * weight) / 100;
}

// A saved sodium figure within `limit`: as it is, a 1000th of it when that is the slip, or undefined.
function withinLimit(value, limit) {
  const mg = amount(value);
  if (mg === undefined || mg <= limit) return value;
  return mg / 1000 <= limit ? mg / 1000 : undefined;
}

const tenth = (v) => Math.round(v * 10) / 10;

/**
 * A food as it is saved (a diary entry, a recent or favourite food) with an impossible sodium put right. A diary entry keeps
 * `base`, the figures for one serving, and `quantity`; both its `base.sodium` and its own scaled `sodium` are corrected, the
 * second from the first. Returns the same object when there is nothing to put right.
 */
export function repairFood(food) {
  if (!food || typeof food !== 'object') return food;
  const quantity = Number(food.quantity) > 0 ? Number(food.quantity) : 1;
  const base = food.base && typeof food.base === 'object' ? food.base : null;

  let next = food;
  if (base && base.sodium !== undefined) {
    const fixed = withinLimit(base.sodium, servingLimit(base.servingSize));
    if (fixed !== base.sodium) {
      const newBase = { ...base };
      next = { ...food, base: newBase };
      if (fixed === undefined) {
        delete newBase.sodium;
        delete next.sodium;
      } else {
        newBase.sodium = fixed;
        next.sodium = tenth(fixed * quantity);
      }
    }
  } else if (food.sodium !== undefined) {
    // No saved base (an older entry, or a food that is not a log): its own figure, which is for `quantity` servings.
    const fixed = withinLimit(food.sodium, servingLimit(food.servingSize) * quantity);
    if (fixed !== food.sodium) {
      next = { ...food };
      if (fixed === undefined) delete next.sodium;
      else next.sodium = fixed;
    }
  }
  return next;
}

/** A list of foods with each put right; the same list when none needed it. */
export function repairFoods(foods) {
  if (!Array.isArray(foods)) return foods;
  const fixed = foods.map(repairFood);
  return fixed.some((f, i) => f !== foods[i]) ? fixed : foods;
}

/** The diary's meals ({ ..., foods: [] }) with each food put right; the same list when none needed it. */
export function repairMeals(meals) {
  if (!Array.isArray(meals)) return meals;
  const fixed = meals.map((meal) => {
    if (!meal || !Array.isArray(meal.foods)) return meal;
    const foods = repairFoods(meal.foods);
    return foods === meal.foods ? meal : { ...meal, foods };
  });
  return fixed.some((m, i) => m !== meals[i]) ? fixed : meals;
}
