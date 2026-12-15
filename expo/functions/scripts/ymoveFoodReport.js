// functions/scripts/ymoveFoodReport.js
//
// The parts of the YMove food check (ymoveFoodCheck.js) that need no network: the foods, barcodes and recipe searches it tries, how an answer is
// summed up, and the report. The check answers one question before the app's food search, barcode scan and recipes are moved to YMove: for what
// people really log and scan, does YMove send sensible foods with the figures the app rates a food on (calories, protein, fat, carbs, fibre, sugar,
// sodium, saturated fat)?

/** Everyday foods, and the lunches and breakfasts people have typed to the Coach. Only a start: --foods="a,b" asks about others. */
export const DEFAULT_FOODS = [
  'chicken breast', 'brown rice', 'white rice cooked', 'banana', 'apple', 'egg', 'scrambled eggs', 'oatmeal', 'greek yogurt', 'almonds',
  'peanut butter', 'salmon', 'avocado', 'broccoli', 'sweet potato', 'whey protein', 'whole milk', 'cheddar cheese', 'white bread', 'pasta cooked',
  'ground beef 80/20', 'steak', 'bacon', 'tuna canned', 'tofu', 'black beans', 'spinach', 'orange juice', 'coffee with milk', 'pork street tacos',
  'cheeseburger', 'pepperoni pizza', 'french fries', 'caesar salad', 'protein bar', 'cottage cheese', 'hummus', 'olive oil', 'blueberries', 'turkey sandwich',
];

/** Barcodes to try when none are given: the one in YMove's own docs, and three products Open Food Facts lists everywhere. A smoke test, not coverage. */
export const DEFAULT_BARCODES = ['041631000564', '3017620422003', '5449000000996', '737628064502'];

/** What to ask the recipe search: a word, and the filters the app would use (a diet, a meal). */
export const DEFAULT_RECIPE_SEARCHES = [
  { label: 'chicken', query: 'chicken' },
  { label: 'salad', query: 'salad' },
  { label: 'smoothie', query: 'smoothie' },
  { label: 'pasta', query: 'pasta' },
  { label: 'high protein breakfast', filters: { diet: 'high_protein', mealType: 'breakfast' } },
  { label: 'vegan dinner', filters: { diet: 'vegan', mealType: 'dinner' } },
  { label: 'under 400 calories, lunch', filters: { maxCalories: 400, mealType: 'lunch' } },
];

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const round = (v) => (v === null ? '?' : String(Math.round(v * 10) / 10));

/** The figures the app rates a food on, as YMove sends them. */
export const RATING_FIGURES = ['calories', 'protein', 'fat', 'carbs', 'fiber', 'sugar', 'sodium', 'saturatedFat'];

/** Calories, protein, fat and carbs per 100 g, to a tenth (null where the serving weight is not known). */
export function per100g(food) {
  const grams = num(food?.servingSize);
  if (!grams || grams <= 0) return null;
  const out = {};
  for (const name of ['calories', 'protein', 'fat', 'carbs']) {
    const v = num(food[name]);
    out[name] = v === null ? null : Math.round((v / grams) * 1000) / 10;
  }
  return out;
}

/** One food as one line: its name, brand, serving, the figures per serving and per 100 g, and where YMove got it. A figure it does not send is a "?". */
export function describeFood(food) {
  const name = food?.displayName || food?.shortName || food?.name || '(no name)';
  const brand = food?.brand ? ` [${food.brand}]` : '';
  const serving = food?.servingDescription || (num(food?.servingSize) ? `${num(food.servingSize)} g` : 'serving ?');
  const figures = `${round(num(food?.calories))} kcal, P ${round(num(food?.protein))} F ${round(num(food?.fat))} C ${round(num(food?.carbs))}`;
  const hundred = per100g(food);
  const per = hundred ? ` | per 100 g: ${round(hundred.calories)} kcal, P ${round(hundred.protein)} F ${round(hundred.fat)} C ${round(hundred.carbs)}` : ' | per 100 g: ?';
  return `${name}${brand} | ${serving} | ${figures}${per} | ${food?.source || '?'}`;
}

/** The rating figures a food does not send (null or missing). */
export const missingFigures = (food) => RATING_FIGURES.filter((name) => num(food?.[name]) === null);

/**
 * Runs `task` on every item, `concurrency` at a time, in order of items. `task` gives its answer, or null when YMove could not be asked; after `giveUpAfter`
 * of those in a row the rest are not asked (a wrong key or a limit reached fails every request the same way).
 * @returns {Promise<{ item: any, asked: boolean, value?: any }[]>}
 */
export async function runAll({ items, task, concurrency = 3, giveUpAfter = 5 }) {
  const results = new Array(items.length);
  let next = 0;
  let failuresInARow = 0;
  const worker = async () => {
    while (next < items.length && failuresInARow < giveUpAfter) {
      const index = next;
      next += 1;
      const value = await task(items[index]);
      if (value === null || value === undefined) {
        failuresInARow += 1;
        results[index] = { item: items[index], asked: false };
      } else {
        failuresInARow = 0;
        results[index] = { item: items[index], asked: true, value };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
  return items.map((item, i) => results[i] || { item, asked: false });
}

/** The foods section: for each search, how many foods YMove has for it and its first three, then how complete the first results are. */
export function formatFoods(results, { shown = 3 } = {}) {
  const asked = results.filter((r) => r.asked);
  const lines = [`FOODS: ${asked.length} of ${results.length} searches answered.`];
  if (asked.length === 0) return [...lines, '  Nothing to show: YMove did not answer. (A wrong key, a limit or no network does this.)'];
  const tops = asked.map((r) => r.value.items[0]).filter(Boolean);
  const empty = asked.filter((r) => r.value.items.length === 0).map((r) => r.item);
  lines.push(`  ${tops.length} of ${asked.length} had a first result${empty.length ? `; no foods at all for: ${empty.join(', ')}` : ''}.`);
  if (tops.length > 0) {
    const without = (name) => tops.filter((f) => num(f[name]) === null).length;
    lines.push(`  First results missing a figure (of ${tops.length}): ${RATING_FIGURES.map((n) => `${n} ${without(n)}`).join(', ')}.`);
    lines.push('  The app rates a food on sodium and saturated fat as well, so those two matter most.');
    lines.push(`  ${bySource(asked.flatMap((r) => r.value.items.slice(0, shown)))}`);
  }
  for (const r of results) {
    lines.push('');
    if (!r.asked) {
      lines.push(`> ${r.item}: NOT ASKED`);
      continue;
    }
    lines.push(`> ${r.item}  (${r.value.total} foods)`);
    r.value.items.slice(0, shown).forEach((food) => lines.push(`    ${describeFood(food)}${missingNote(food)}`));
    if (r.value.items.length === 0) lines.push('    nothing');
  }
  return lines;
}

const missingNote = (food) => (missingFigures(food).length ? `  (missing: ${missingFigures(food).join(', ')})` : '');

/** One line on the foods shown, by where YMove got them (staple, usda, openfoodfacts): how many, and how many send sodium, saturated fat and all eight figures. */
function bySource(foods) {
  const groups = new Map();
  for (const food of foods) {
    const name = food?.source || '?';
    const g = groups.get(name) || { n: 0, sodium: 0, saturatedFat: 0, all: 0 };
    g.n += 1;
    if (num(food?.sodium) !== null) g.sodium += 1;
    if (num(food?.saturatedFat) !== null) g.saturatedFat += 1;
    if (missingFigures(food).length === 0) g.all += 1;
    groups.set(name, g);
  }
  const parts = [...groups.entries()].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]))
    .map(([name, g]) => `${name} ${g.n} (sodium ${g.sodium}, saturated fat ${g.saturatedFat}, all eight ${g.all})`);
  return `By source, over the ${foods.length} foods shown below: ${parts.join('; ')}.`;
}

/**
 * The by-id section: the first food of a few searches opened again by its id, which is how the app opens a food it has listed. `results` come from runAll,
 * with { query, food } as the item (the food as the search sent it) and the food opened as the value.
 */
export function formatRoundTrip(results) {
  const opened = results.filter((r) => r.asked);
  const lines = [`BY ID: ${opened.length} of ${results.length} foods opened again by the id the search gave.`];
  for (const r of results) {
    const { query, food } = r.item;
    const label = `${query}: ${food.displayName || food.shortName || food.name || '(no name)'} (id ${food.id})`;
    if (!r.asked) {
      lines.push(`  ${label}: could not be opened`);
      continue;
    }
    const before = num(food.calories);
    const after = num(r.value.calories);
    const same = before !== null && after !== null && Math.abs(before - after) < 0.05;
    const missing = missingFigures(r.value);
    lines.push(`  ${label}: ${same ? `same calories (${round(after)})` : `calories differ: ${round(before)} in the search, ${round(after)} opened`}${missing.length ? `  (missing: ${missing.join(', ')})` : ''}`);
  }
  return lines;
}

/** The barcode section. */
export function formatBarcodes(results) {
  const asked = results.filter((r) => r.asked);
  const found = asked.filter((r) => r.value.found);
  const lines = [`BARCODES: ${found.length} found of ${asked.length} asked${asked.length < results.length ? ` (${results.length - asked.length} not asked)` : ''}.`];
  for (const r of results) {
    if (!r.asked) lines.push(`  ${r.item}: NOT ASKED`);
    else if (!r.value.found) lines.push(`  ${r.item}: no such product`);
    else lines.push(`  ${r.item}: ${describeFood(r.value.food)}${missingFigures(r.value.food).length ? `  (missing: ${missingFigures(r.value.food).join(', ')})` : ''}`);
  }
  return lines;
}

/** The recipes section: per search the number of recipes and the first few with their figures per serving; then what the first recipe's own page holds. */
export function formatRecipes(results, detail) {
  const asked = results.filter((r) => r.asked);
  const lines = [`RECIPES: ${asked.length} of ${results.length} searches answered.`];
  for (const r of results) {
    lines.push('');
    if (!r.asked) {
      lines.push(`> ${r.item.label}: NOT ASKED`);
      continue;
    }
    lines.push(`> ${r.item.label}  (${r.value.total} recipes)`);
    r.value.items.slice(0, 4).forEach((x) => {
      const time = num(x.prepTimeMin) !== null || num(x.cookTimeMin) !== null ? `${(num(x.prepTimeMin) || 0) + (num(x.cookTimeMin) || 0)} min` : '? min';
      lines.push(`    ${x.title || '(no title)'} | ${round(num(x.calories))} kcal, P ${round(num(x.protein))} C ${round(num(x.carbs))} F ${round(num(x.fat))} per serving | ${time} | ${x.imageUrl ? 'picture' : 'no picture'}`);
    });
    if (r.value.items.length === 0) lines.push('    nothing');
  }
  if (detail) {
    const ingredients = Array.isArray(detail.ingredients) ? detail.ingredients : [];
    const steps = Array.isArray(detail.instructions) ? detail.instructions : [];
    const withGrams = ingredients.filter((i) => num(i?.gramsEquivalent) !== null).length;
    lines.push('', `One recipe whole ("${detail.title || '?'}"): ${ingredients.length} ingredients (${withGrams} with a weight in grams), ${steps.length} steps, ${detail.servings ?? '?'} servings.`);
  }
  return lines;
}

/** The plan section: what YMove says about the account, with anything that looks like a key left out. */
export function formatUsage(usage) {
  if (!usage) return ['USAGE: YMove did not answer.'];
  const clean = JSON.stringify(usage, (key, value) => (typeof value === 'string' && /^ym_/i.test(value) ? '(left out)' : value), 2);
  return ['USAGE (what YMove says about the account):', ...clean.split('\n').map((l) => `  ${l}`)];
}

/** The limit section: what YMove said about how fast it may be asked (it publishes no number), from the stats of ymovePatientFetch.js. */
export function formatRateLimit(stats) {
  if (!stats || !stats.requests) return [];
  const redact = (text) => String(text).replace(/ym_[A-Za-z0-9_]+/g, '(left out)');
  if (!stats.limited) return [`RATE LIMIT: YMove did not refuse any of the ${stats.requests} requests (about ${stats.paceMs} ms apart).`];
  const asked = stats.askedFor.map((v) => (v === null ? 'nothing' : `${v} s`)).join(', ');
  const lines = [
    `RATE LIMIT: YMove said "too many requests" (429) ${stats.limited} times in ${stats.requests} requests, about ${stats.paceMs} ms apart. The check waited ${stats.waitedSec} s in all.`,
    `  Retry-After, each time: ${asked}.`,
  ];
  if (stats.tooLong) lines.push(`  One was longer than the ${stats.maxWaitSec} s the check waits, so that request was given up on.`);
  const names = Object.keys(stats.headers || {});
  lines.push(names.length
    ? `  Headers about limits on the first refusal: ${names.map((n) => `${n}=${redact(stats.headers[n])}`).join(', ')}.`
    : '  The first refusal had no headers about limits.');
  if (stats.body) lines.push(`  Its words: ${redact(stats.body)}`);
  return lines;
}
