// functions/src/ymoveFoodRows.js
//
// YMove's foods (ymoveNutrition.js) as the rows the app already reads: the Calorie API's shapes (a row with calories_100g, protein_100g, ..., a barcode answer
// with nutrition_per_100g), so services/calorieApiService.js, lib/barcodeFood.js and the rating built on them are not touched. What YMove sends is per serving
// (servingSize in grams, calories, protein, ..., sodium in mg); here it is turned into per 100 g.
//
// What is left out, and why (all of it seen in YMove's answers on 15 December 2026, docs/DEVICE_CHECKS.md):
//   - YMove's own "staple" entries. They come first for common foods, have no sodium, saturated fat, fibre or sugar, and several are not per 100 g: "Banana"
//     105 kcal and "Apple" 95 kcal (a whole fruit), "Greek Yogurt" 13 kcal, "Cottage Cheese" 23 kcal, "Black Beans" 29 kcal, "Pasta" 371 kcal for "pasta cooked".
//   - Foods with no calories figure or no serving weight (nothing to work out per 100 g), and entries with no name, or named "Product" and the barcode, which is
//     what YMove sends for a barcode it has no product for (all zeros).
// What is added: the foods are put in the order a person expects (the food named as asked first, USDA's generic foods before packaged ones), since YMove's own
// order put "Chicken Light Meat" before "Chicken Breast" and cookies before peanut butter.
import {
  searchYmoveFoods, getYmoveFood, lookupYmoveBarcode,
} from './ymoveNutrition.js';

const FOODS_ASKED_FOR = 25;

const numberOrNull = (v) => (v === null || v === undefined || v === '' || typeof v === 'boolean' || !Number.isFinite(Number(v)) ? null : Number(v));
const tenth = (v) => Math.round(v * 10) / 10;

/** YMove's own short list of common foods. */
export const isStaple = (food) => food?.source === 'staple' || String(food?.id ?? '').startsWith('staple:');

/** The name without the brand YMove puts after it ("Banana (Huel)" for the brand Huel is "Banana"; the brand is its own field). */
function nameOf(food) {
  const raw = String(food?.displayName || food?.name || food?.shortName || '').trim();
  const brand = typeof food?.brand === 'string' ? food.brand.trim() : '';
  const tail = brand ? ` (${brand})` : '';
  return tail && raw.toLowerCase().endsWith(tail.toLowerCase()) ? raw.slice(0, raw.length - tail.length).trim() : raw;
}

/**
 * One YMove food as a row of the app's shape, per 100 g, or null when it cannot be one (see the top of this file).
 * Figures YMove does not send are left out of the row, never made 0.
 */
export function foodRowFromYmove(food) {
  if (!food || typeof food !== 'object' || food.id === null || food.id === undefined || food.id === '') return null;
  const name = nameOf(food);
  if (!name || /^product\s+\d+$/i.test(name)) return null;
  const grams = numberOrNull(food.servingSize);
  const calories = numberOrNull(food.calories);
  if (!(grams > 0) || calories === null || calories < 0) return null;

  const per100g = (value) => {
    const n = numberOrNull(value);
    return n === null || n < 0 ? undefined : tenth((n / grams) * 100);
  };
  const row = {
    id: String(food.id),
    name,
    serving_size: 100,
    serving_unit: 'g',
    calories_100g: tenth((calories / grams) * 100),
    protein_100g: per100g(food.protein),
    carbs_100g: per100g(food.carbs),
    fat_100g: per100g(food.fat),
    fiber_100g: per100g(food.fiber),
    sugar_100g: per100g(food.sugar),
    saturated_fat_100g: per100g(food.saturatedFat),
    sodium_100g: per100g(food.sodium),
  };
  if (typeof food.brand === 'string' && food.brand.trim()) row.brand_name = food.brand.trim();
  if (typeof food.imageUrl === 'string' && /^https:\/\//i.test(food.imageUrl)) row.image_url = food.imageUrl;
  for (const key of Object.keys(row)) if (row[key] === undefined) delete row[key];
  return row;
}

const wordsOf = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean);
const sameWord = (a, b) => a === b || `${a}s` === b || a === `${b}s` || `${a}es` === b || a === `${b}es`;

/** How well a food's name fits what was asked: 0 the name as asked, 1 all the words, 2 some of them, 3 none; and how many other words the name has. */
function fit(askedWords, name) {
  const all = wordsOf(name);
  const bare = wordsOf(String(name).replace(/\([^)]*\)/g, ' '));
  const has = (words, w) => words.some((t) => sameWord(w, t));
  const present = askedWords.filter((w) => has(all, w)).length;
  if (askedWords.length > 0 && bare.length === askedWords.length && askedWords.every((w) => has(bare, w))) return { tier: 0, extra: 0 };
  if (askedWords.length > 0 && present === askedWords.length) return { tier: 1, extra: bare.length - askedWords.length };
  if (present > 0) return { tier: 2, extra: bare.length };
  return { tier: 3, extra: bare.length };
}

const SOURCE_ORDER = { usda: 0, openfoodfacts: 1 };

/**
 * The rows for a page of YMove foods asked for with `query`: staples and unusable entries left out, the rest in the order described at the top of this file
 * (the sort is stable, so YMove's own order breaks any tie).
 */
export function foodRowsFromYmove(query, foods) {
  const askedWords = wordsOf(query);
  const kept = [];
  (Array.isArray(foods) ? foods : []).forEach((food) => {
    if (isStaple(food)) return;
    const row = foodRowFromYmove(food);
    if (!row) return;
    kept.push({ row, source: SOURCE_ORDER[food.source] ?? 2, ...fit(askedWords, food.displayName || food.name || food.shortName || row.name) });
  });
  kept.sort((a, b) => a.tier - b.tier || a.source - b.source || a.extra - b.extra);
  return kept.map((k) => k.row);
}

/**
 * A barcode answer in the shape lib/barcodeFood.js reads ({ found, barcode, product, nutrition_per_100g }, sodium in grams), from the food YMove sent for the
 * code. { found: false } when it is not a usable food: YMove answers a code it has no product for with a food named "Product" and the code, all zeros.
 */
export function barcodeAnswerFromYmove(food, code) {
  const row = foodRowFromYmove(food);
  if (!row) return { found: false };
  const nutrition = {
    energy_kcal: row.calories_100g,
    protein_g: row.protein_100g,
    carbohydrates_g: row.carbs_100g,
    fat_g: row.fat_100g,
    fiber_g: row.fiber_100g,
    sugars_g: row.sugar_100g,
    saturated_fat_g: row.saturated_fat_100g,
    sodium_g: row.sodium_100g === undefined ? undefined : Number((row.sodium_100g / 1000).toFixed(4)),
  };
  for (const key of Object.keys(nutrition)) if (nutrition[key] === undefined) delete nutrition[key];
  return {
    found: true,
    barcode: String(food.barcode || code),
    product: { name: row.name, ...(row.brand_name ? { brand: row.brand_name } : {}) },
    nutrition_per_100g: nutrition,
  };
}

/** The search as the app asks it: { data: rows, total }, or null when YMove could not be asked. */
export async function searchFoodRows({ query, apiKey, fetchFn }) {
  const page = await searchYmoveFoods({ query, apiKey, pageSize: FOODS_ASKED_FOR, fetchFn });
  return page ? { data: foodRowsFromYmove(query, page.items), total: page.total } : null;
}

/** One food by the id a search row carried: { data: row }, or null when YMove has no usable food for it or could not be asked. */
export async function foodRowById({ id, apiKey, fetchFn }) {
  const food = await getYmoveFood({ id, apiKey, fetchFn });
  const row = food ? foodRowFromYmove(food) : null;
  return row ? { data: row } : null;
}

/** A barcode is 6 to 14 digits (EAN-8 to ITF-14); the camera also reads QR codes and the like, which are not products. */
export const isBarcode = (value) => /^\d{6,14}$/.test(String(value ?? '').trim());

/** The barcode as the app asks it: the answer of barcodeAnswerFromYmove ({ found: false } when YMove has no food for the code), or null when YMove could not be asked. */
export async function barcodeAnswer({ code, apiKey, fetchFn }) {
  const clean = String(code).trim();
  if (!isBarcode(clean)) return { found: false };
  const answer = await lookupYmoveBarcode({ code: clean, apiKey, fetchFn });
  return answer ? barcodeAnswerFromYmove(answer.food, clean) : null;
}
