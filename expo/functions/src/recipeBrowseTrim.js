// functions/src/recipeBrowseTrim.js
//
// What the browseSpoonacularRecipes and browseSpoonacularRecipesBatch proxies (index.js) send back to the app: each recipe of
// Spoonacular's complexSearch answer cut down to the fields the Recipes tab reads (lib/recipePicks.js, mapBrowseResult).
//
// With addRecipeInformation and addRecipeNutrition on, Spoonacular sends every recipe whole: the summary, the steps with their
// equipment, every nutrient of the recipe and of each ingredient, the flavonoids, the wine pairings. The tab opens with 36 + 18
// recipes and shows a title, a photo and a few figures for each, so most of the download (and the time the phone spends reading
// it) was for fields nothing looked at. The fields kept are named exactly as Spoonacular names them, so the answer has the same
// shape as before, only shorter, and an older version of the app reads it as it always did.

// The nutrients the tab shows or ranks by (mapBrowseResult asks for these four by name).
const NUTRIENTS = ['Calories', 'Protein', 'Carbohydrates', 'Fat'];

// An ingredient of an ingredient search (fillIngredients): the tab reads its name, or the line as written when there is no name.
const ingredientOf = (i) => (i && typeof i === 'object' ? { name: i.name, original: i.original } : null);
const ingredients = (list) => (Array.isArray(list) ? list.map(ingredientOf).filter(Boolean) : undefined);

/** One recipe of the answer with only the fields the app reads. Anything that is not a recipe object is passed on as it is. */
export function trimBrowseResult(recipe) {
  if (!recipe || typeof recipe !== 'object') return recipe;
  const out = {
    id: recipe.id,
    title: recipe.title,
    image: recipe.image,
    readyInMinutes: recipe.readyInMinutes,
    healthScore: recipe.healthScore,
    aggregateLikes: recipe.aggregateLikes,
    servings: recipe.servings,
    dishTypes: recipe.dishTypes,
    cuisines: recipe.cuisines,
  };
  const used = ingredients(recipe.usedIngredients);
  const missed = ingredients(recipe.missedIngredients);
  if (used) out.usedIngredients = used;
  if (missed) out.missedIngredients = missed;
  const nutrients = recipe.nutrition && Array.isArray(recipe.nutrition.nutrients) ? recipe.nutrition.nutrients : null;
  if (nutrients) {
    out.nutrition = {
      nutrients: nutrients
        .filter((n) => n && NUTRIENTS.includes(n.name))
        .map((n) => ({ name: n.name, amount: n.amount, unit: n.unit })),
    };
  }
  return out;
}

/** A list of recipes, each trimmed. Anything that is not a list gives an empty one. */
export function trimBrowseResults(results) {
  return Array.isArray(results) ? results.map(trimBrowseResult) : [];
}
