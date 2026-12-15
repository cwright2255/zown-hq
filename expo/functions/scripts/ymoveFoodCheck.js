// functions/scripts/ymoveFoodCheck.js
//
// Before the app's food search, barcode scan and recipes are moved to YMove: what does YMove really send? Asks YMove's food search about everyday foods,
// looks up a few barcodes, searches its recipes, opens one recipe whole and reads the account's usage, then prints it all for a person to look over
// (the report is described in ymoveFoodReport.js). No exercise or video is asked for, so none of this counts toward the plan's monthly limit of exercises.
//
// Run from expo/functions, with the key in this terminal only (it is not printed and goes nowhere but YMove):
//   export YMOVE_API_KEY="ym_..."
//   node scripts/ymoveFoodCheck.js
// Options: --only=usage|foods|barcodes|recipes (one section), --limit=10 (the first 10 foods), --foods="oatmeal,tuna salad", --barcodes="041631000564,3017620422003",
// --recipes="lasagna,curry", --country=US (lets YMove favour that country's packaged products), --source=usda|openfoodfacts (foods from that source only),
// --pace=300 (milliseconds between requests).
// YMove refuses requests that come too fast (429). The check asks one at a time, pauses between requests, and waits as long as YMove asks before asking again;
// the last lines say how often that happened and what YMove said about its limit. The foods section also opens the first food of five searches by its id.
import {
  searchYmoveFoods, getYmoveFood, lookupYmoveBarcode, searchYmoveRecipes, getYmoveRecipe, getYmoveUsage,
} from '../src/ymoveNutrition.js';
import { isStaple } from '../src/ymoveFoodRows.js';
import {
  DEFAULT_FOODS, DEFAULT_BARCODES, DEFAULT_RECIPE_SEARCHES, runAll, formatFoods, formatRoundTrip, formatBarcodes, formatRecipes, formatUsage, formatRateLimit,
} from './ymoveFoodReport.js';
import { makePatientFetch } from './ymovePatientFetch.js';

const apiKey = process.env.YMOVE_API_KEY;
if (!apiKey) {
  console.error('YMOVE_API_KEY is not set in this terminal. Run: export YMOVE_API_KEY="ym_..." and then this again.');
  process.exit(2);
}

const SECTIONS = ['usage', 'foods', 'barcodes', 'recipes'];
const options = { only: null, limit: 0, foods: [], barcodes: [], recipes: [], country: '', source: '', pace: 300 };
const list = (v) => v.split(',').map((n) => n.trim()).filter(Boolean);
for (const arg of process.argv.slice(2)) {
  const [name, value] = arg.split(/=(.*)/s);
  if (name === '--only' && SECTIONS.includes(value)) options.only = value;
  else if (name === '--limit' && /^\d+$/.test(value || '')) options.limit = Number(value);
  else if (name === '--foods' && value) options.foods = list(value);
  else if (name === '--barcodes' && value) options.barcodes = list(value);
  else if (name === '--recipes' && value) options.recipes = list(value);
  else if (name === '--country' && /^[A-Za-z]{2}$/.test(value || '')) options.country = value.toUpperCase();
  else if (name === '--source' && ['usda', 'openfoodfacts'].includes(value)) options.source = value;
  else if (name === '--pace' && /^\d{1,4}$/.test(value || '')) options.pace = Number(value);
  else {
    console.error(`Unknown option: ${arg}`);
    process.exit(2);
  }
}
const wants = (section) => !options.only || options.only === section;
const out = (lines) => { lines.forEach((l) => console.log(l)); console.log(''); };
const patient = makePatientFetch({ paceMs: options.pace });
const fetchFn = patient.fetch;

if (wants('usage')) out(formatUsage(await getYmoveUsage({ apiKey, fetchFn })));

if (wants('foods')) {
  let queries = options.foods.length > 0 ? options.foods : DEFAULT_FOODS;
  if (options.limit > 0) queries = queries.slice(0, options.limit);
  console.log(`Asking YMove's food search about ${queries.length} foods...`);
  const results = await runAll({
    items: queries, concurrency: 1, task: (query) => searchYmoveFoods({ query, apiKey, pageSize: 10, country: options.country, source: options.source, fetchFn }),
  });
  out(formatFoods(results));
  // The app opens a food it has listed by its id, so the first food that is not a staple of a few searches is opened that way too.
  const picks = results.filter((r) => r.asked).map((r) => ({ query: r.item, food: r.value.items.find((f) => !isStaple(f) && f.id !== undefined && f.id !== null) }))
    .filter((p) => p.food).slice(0, 5);
  if (picks.length > 0) out(formatRoundTrip(await runAll({ items: picks, concurrency: 1, task: (p) => getYmoveFood({ id: p.food.id, apiKey, fetchFn }) })));
}

if (wants('barcodes')) {
  const codes = options.barcodes.length > 0 ? options.barcodes : DEFAULT_BARCODES;
  console.log(`Looking up ${codes.length} barcodes...`);
  out(formatBarcodes(await runAll({ items: codes, concurrency: 1, task: (code) => lookupYmoveBarcode({ code, apiKey, country: options.country, fetchFn }) })));
}

if (wants('recipes')) {
  const searches = options.recipes.length > 0 ? options.recipes.map((q) => ({ label: q, query: q })) : DEFAULT_RECIPE_SEARCHES;
  console.log(`Searching YMove's recipes ${searches.length} ways...`);
  const results = await runAll({ items: searches, concurrency: 1, task: (s) => searchYmoveRecipes({ query: s.query, filters: s.filters, apiKey, pageSize: 10, fetchFn }) });
  const first = results.find((r) => r.asked && r.value.items[0]?.id !== undefined);
  const detail = first ? await getYmoveRecipe({ id: first.value.items[0].id, apiKey, fetchFn }) : null;
  out(formatRecipes(results, detail));
}

out(formatRateLimit(patient.stats));
