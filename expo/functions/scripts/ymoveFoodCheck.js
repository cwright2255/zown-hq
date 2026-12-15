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
// --recipes="lasagna,curry", --country=US (lets YMove favour that country's packaged products).
import {
  searchYmoveFoods, lookupYmoveBarcode, searchYmoveRecipes, getYmoveRecipe, getYmoveUsage,
} from '../src/ymoveNutrition.js';
import {
  DEFAULT_FOODS, DEFAULT_BARCODES, DEFAULT_RECIPE_SEARCHES, runAll, formatFoods, formatBarcodes, formatRecipes, formatUsage,
} from './ymoveFoodReport.js';

const apiKey = process.env.YMOVE_API_KEY;
if (!apiKey) {
  console.error('YMOVE_API_KEY is not set in this terminal. Run: export YMOVE_API_KEY="ym_..." and then this again.');
  process.exit(2);
}

const SECTIONS = ['usage', 'foods', 'barcodes', 'recipes'];
const options = { only: null, limit: 0, foods: [], barcodes: [], recipes: [], country: '' };
const list = (v) => v.split(',').map((n) => n.trim()).filter(Boolean);
for (const arg of process.argv.slice(2)) {
  const [name, value] = arg.split(/=(.*)/s);
  if (name === '--only' && SECTIONS.includes(value)) options.only = value;
  else if (name === '--limit' && /^\d+$/.test(value || '')) options.limit = Number(value);
  else if (name === '--foods' && value) options.foods = list(value);
  else if (name === '--barcodes' && value) options.barcodes = list(value);
  else if (name === '--recipes' && value) options.recipes = list(value);
  else if (name === '--country' && /^[A-Za-z]{2}$/.test(value || '')) options.country = value.toUpperCase();
  else {
    console.error(`Unknown option: ${arg}`);
    process.exit(2);
  }
}
const wants = (section) => !options.only || options.only === section;
const out = (lines) => { lines.forEach((l) => console.log(l)); console.log(''); };

if (wants('usage')) out(formatUsage(await getYmoveUsage({ apiKey })));

if (wants('foods')) {
  let queries = options.foods.length > 0 ? options.foods : DEFAULT_FOODS;
  if (options.limit > 0) queries = queries.slice(0, options.limit);
  console.log(`Asking YMove's food search about ${queries.length} foods...`);
  const results = await runAll({ items: queries, task: (query) => searchYmoveFoods({ query, apiKey, pageSize: 10, country: options.country }) });
  out(formatFoods(results));
}

if (wants('barcodes')) {
  const codes = options.barcodes.length > 0 ? options.barcodes : DEFAULT_BARCODES;
  console.log(`Looking up ${codes.length} barcodes...`);
  out(formatBarcodes(await runAll({ items: codes, task: (code) => lookupYmoveBarcode({ code, apiKey, country: options.country }) })));
}

if (wants('recipes')) {
  const searches = options.recipes.length > 0 ? options.recipes.map((q) => ({ label: q, query: q })) : DEFAULT_RECIPE_SEARCHES;
  console.log(`Searching YMove's recipes ${searches.length} ways...`);
  const results = await runAll({ items: searches, task: (s) => searchYmoveRecipes({ query: s.query, filters: s.filters, apiKey, pageSize: 10 }) });
  const first = results.find((r) => r.asked && r.value.items[0]?.id !== undefined);
  const detail = first ? await getYmoveRecipe({ id: first.value.items[0].id, apiKey }) : null;
  out(formatRecipes(results, detail));
}
