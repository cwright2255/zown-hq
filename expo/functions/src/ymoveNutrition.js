// functions/src/ymoveNutrition.js
//
// YMove's food and recipe API (the same account and key as the exercise videos, ymoveExercise.js), as plain requests: a search of foods, one food by
// barcode, a search of recipes, one recipe whole, and the account's usage. Each gives what YMove sent, or null when YMove could not be asked (a wrong key,
// a limit reached, no network), with the status logged and never the key or the words searched for. Nothing is cached or kept here.
//
// The shapes are the ones YMove documents: a list comes as { data: [...], pagination: { page, pageSize, total, totalPages } }, a single food or recipe
// under `data`. A bare list or a bare item is read the same way, since the answers could not be checked against the real service when this was written.
import { YMOVE_BASE_URL, TIMEOUT_MS, getJson } from './ymoveExercise.js';

const TAG = 'ymoveNutrition';
const enc = encodeURIComponent;

const itemOf = (json) => {
  if (!json || typeof json !== 'object') return null;
  const item = 'data' in json ? json.data : json;
  return item && typeof item === 'object' && !Array.isArray(item) ? item : null;
};

/** The page of items in an answer: { items, total } with total as YMove counts it, or null when there was no answer. */
function pageOf(json) {
  if (!json) return null;
  const items = Array.isArray(json) ? json : json.data;
  const list = Array.isArray(items) ? items : [];
  const total = Number(json.pagination?.total);
  return { items: list, total: Number.isFinite(total) ? total : list.length };
}

/**
 * `fetchFn` that asks once more, after a short wait, when YMove answers 429 ("too many requests"): the wait Retry-After says up to `maxWaitMs`, else `waitMs`.
 * For the functions a person is waiting on; a second 429 is given back as it is. (YMove sends no Retry-After today: docs/DEVICE_CHECKS.md.)
 */
export function retryingFetch({
  fetchFn = (...args) => fetch(...args), sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); }), waitMs = 1200, maxWaitMs = 3000,
} = {}) {
  return async (url, options) => {
    const first = await fetchFn(url, options);
    if (first.status !== 429) return first;
    const seconds = Number(first.headers?.get?.('retry-after'));
    const wait = first.headers?.get?.('retry-after') && Number.isFinite(seconds) && seconds >= 0 ? Math.min(seconds * 1000, maxWaitMs) : waitMs;
    await sleep(wait);
    return fetchFn(url, options);
  };
}

const FOOD_SOURCES = ['usda', 'openfoodfacts'];

/**
 * A page of foods for a search term: { items, total }, or null. `country` ("US") lets YMove favour that country's packaged products; `source` ("usda" or
 * "openfoodfacts") asks for foods from that one source (any other value is left out, which means all of them, including YMove's own short list of staples).
 */
export async function searchYmoveFoods({ query, apiKey, pageSize = 20, country, source, fetchFn = fetch }) {
  const url = `${YMOVE_BASE_URL}/foods?query=${enc(query)}&pageSize=${pageSize}${country ? `&country=${enc(country)}` : ''}${FOOD_SOURCES.includes(source) ? `&source=${source}` : ''}`;
  return pageOf(await getJson({ fetchFn, apiKey, url, label: 'food search', tag: TAG }));
}

/** One food, by the id a search gave: the food, or null. */
export async function getYmoveFood({ id, apiKey, fetchFn = fetch }) {
  return itemOf(await getJson({ fetchFn, apiKey, url: `${YMOVE_BASE_URL}/foods/${enc(String(id))}`, label: 'food', tag: TAG }));
}

/**
 * A food by its barcode (UPC or EAN): { found: true, food }, { found: false } when YMove has no such product (it answers 404), or null when it could
 * not be asked.
 */
export async function lookupYmoveBarcode({ code, apiKey, country, fetchFn = fetch }) {
  const url = `${YMOVE_BASE_URL}/foods/barcode/${enc(String(code))}${country ? `?country=${enc(country)}` : ''}`;
  let res;
  try {
    res = await fetchFn(url, { headers: { 'X-API-Key': apiKey, Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    console.warn(`[${TAG}] barcode could not be reached`);
    return null;
  }
  if (res.status === 404) return { found: false };
  if (!res.ok) {
    console.warn(`[${TAG}] barcode failed`, { status: res.status });
    return null;
  }
  const food = itemOf(await res.json().catch(() => null));
  return food ? { found: true, food } : { found: false };
}

const RECIPE_FILTERS = ['diet', 'cuisine', 'mealType', 'maxCalories', 'minProtein', 'difficulty', 'maxTime'];

/** A page of recipes: { items, total }, or null. `filters` may hold diet, cuisine, mealType, maxCalories, minProtein, difficulty and maxTime. */
export async function searchYmoveRecipes({ query, filters = {}, apiKey, pageSize = 20, page = 1, fetchFn = fetch }) {
  const parts = [`pageSize=${pageSize}`, `page=${page}`];
  if (query) parts.unshift(`query=${enc(query)}`);
  for (const name of RECIPE_FILTERS) {
    if (filters[name] !== undefined && filters[name] !== null && filters[name] !== '') parts.push(`${name}=${enc(String(filters[name]))}`);
  }
  return pageOf(await getJson({ fetchFn, apiKey, url: `${YMOVE_BASE_URL}/recipes/search?${parts.join('&')}`, label: 'recipe search', tag: TAG }));
}

/** One recipe whole (ingredients and steps too), by id or slug: the recipe, or null. */
export async function getYmoveRecipe({ id, apiKey, fetchFn = fetch }) {
  return itemOf(await getJson({ fetchFn, apiKey, url: `${YMOVE_BASE_URL}/recipes/${enc(String(id))}`, label: 'recipe', tag: TAG }));
}

/** The account's plan and what it has used this month, as YMove sends it, or null. */
export async function getYmoveUsage({ apiKey, fetchFn = fetch }) {
  return itemOf(await getJson({ fetchFn, apiKey, url: `${YMOVE_BASE_URL}/usage`, label: 'usage', tag: TAG }));
}
