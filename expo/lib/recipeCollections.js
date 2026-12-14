// lib/recipeCollections.js
//
// Collections ("cookbooks") for saved recipes: a person's own named groups, like "Desserts" or "Weeknight". The list is plain data, kept
// in the recipe store and saved on the phone and, as one document, in the person's account (store/recipeStore.js). A collection holds the
// ids of saved recipes, not copies of them, so a recipe can be in several collections and removing a collection never removes a recipe.
//
// A collection is { id, name, recipeIds: [string], createdAt: number (ms) }. Every function here returns a new list and leaves the one it
// was given alone.

export const MAX_COLLECTIONS = 30;
export const MAX_COLLECTION_NAME = 40;
export const MAX_RECIPES_IN_COLLECTION = 500;

/** A name as it is kept: trimmed, inner spaces made single, cut to the longest allowed. Not a string gives ''. */
export function cleanCollectionName(name) {
  if (typeof name !== 'string') return '';
  return name.replace(/\s+/g, ' ').trim().slice(0, MAX_COLLECTION_NAME).trim();
}

const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();

/**
 * Why a name cannot be used, or null when it can: 'empty' (nothing but spaces), 'taken' (another collection has it, in any capitals),
 * or 'full' (a new collection when the person already has the most allowed). `exceptId` is the collection being renamed.
 */
export function nameProblem(list, name, exceptId) {
  const clean = cleanCollectionName(name);
  if (!clean) return 'empty';
  const others = (Array.isArray(list) ? list : []).filter((c) => c.id !== exceptId);
  if (others.some((c) => sameName(c.name, clean))) return 'taken';
  if (exceptId === undefined && others.length >= MAX_COLLECTIONS) return 'full';
  return null;
}

/**
 * Makes a list from what was saved: the phone's copy or the cloud's. Anything that is not a collection is dropped, a repeated id or name
 * keeps the first, recipe ids are strings and each once, and the list is cut to the most allowed. Never throws.
 */
export function sanitizeCollections(raw) {
  if (!Array.isArray(raw)) return [];
  const ids = new Set();
  const out = [];
  raw.forEach((c) => {
    if (out.length >= MAX_COLLECTIONS || !c || typeof c !== 'object') return;
    const id = typeof c.id === 'string' ? c.id : '';
    const name = cleanCollectionName(c.name);
    if (!id || !name || ids.has(id) || out.some((o) => sameName(o.name, name))) return;
    ids.add(id);
    const recipeIds = Array.isArray(c.recipeIds)
      ? [...new Set(c.recipeIds.filter((r) => typeof r === 'string' && r))].slice(0, MAX_RECIPES_IN_COLLECTION)
      : [];
    out.push({ id, name, recipeIds, createdAt: Number.isFinite(c.createdAt) ? c.createdAt : 0 });
  });
  return out;
}

/** The list with a new, empty collection at the end. The name must pass nameProblem; a bad one gives the list back unchanged. */
export function addCollection(list, name, id, now = Date.now()) {
  const current = Array.isArray(list) ? list : [];
  if (nameProblem(current, name) || !id || current.some((c) => c.id === id)) return current;
  return [...current, { id, name: cleanCollectionName(name), recipeIds: [], createdAt: now }];
}

/** The list with one collection renamed. A name that cannot be used, or an id that is not there, gives the list back unchanged. */
export function renameCollection(list, id, name) {
  const current = Array.isArray(list) ? list : [];
  if (!current.some((c) => c.id === id) || nameProblem(current, name, id)) return current;
  return current.map((c) => (c.id === id ? { ...c, name: cleanCollectionName(name) } : c));
}

/** The list without one collection. The recipes in it stay saved. */
export function deleteCollection(list, id) {
  return (Array.isArray(list) ? list : []).filter((c) => c.id !== id);
}

/** The list with a recipe put in a collection (once, at the end), or taken out of it. */
export function setRecipeInCollection(list, collectionId, recipeId, inside) {
  const current = Array.isArray(list) ? list : [];
  if (!recipeId) return current;
  return current.map((c) => {
    if (c.id !== collectionId) return c;
    const has = c.recipeIds.includes(recipeId);
    if (inside && !has) {
      return c.recipeIds.length >= MAX_RECIPES_IN_COLLECTION ? c : { ...c, recipeIds: [...c.recipeIds, recipeId] };
    }
    if (!inside && has) return { ...c, recipeIds: c.recipeIds.filter((r) => r !== recipeId) };
    return c;
  });
}

/** True when the recipe is in the collection. */
export function isInCollection(list, collectionId, recipeId) {
  const c = (Array.isArray(list) ? list : []).find((x) => x.id === collectionId);
  return !!c && c.recipeIds.includes(recipeId);
}

/** The collections a recipe is in. */
export function collectionsOfRecipe(list, recipeId) {
  return (Array.isArray(list) ? list : []).filter((c) => c.recipeIds.includes(recipeId));
}

/** The list with a recipe taken out of every collection (it was removed from saved). The same list comes back when it was in none. */
export function withoutRecipe(list, recipeId) {
  const current = Array.isArray(list) ? list : [];
  if (!current.some((c) => c.recipeIds.includes(recipeId))) return current;
  return current.map((c) => (c.recipeIds.includes(recipeId) ? { ...c, recipeIds: c.recipeIds.filter((r) => r !== recipeId) } : c));
}

/**
 * The saved recipes that are in a collection, in the order they are saved. A recipe the collection remembers but that is no longer saved
 * (removed on another phone) is not shown.
 */
export function recipesInCollection(collection, savedRecipes) {
  if (!collection) return Array.isArray(savedRecipes) ? savedRecipes : [];
  const ids = new Set(collection.recipeIds);
  return (Array.isArray(savedRecipes) ? savedRecipes : []).filter((r) => r && ids.has(r.id));
}

/**
 * Which copy to keep when the phone's and the account's differ: the one saved last. `at` is when each was last changed (ms; 0 or
 * missing counts as never). On a tie the phone's stays, and nothing needs sending.
 * Returns { from: 'local' | 'cloud', send: boolean } (send: the account's copy is out of date).
 */
export function whichCopy(localAt, cloudAt, cloudExists) {
  const local = Number.isFinite(localAt) ? localAt : 0;
  const cloud = cloudExists && Number.isFinite(cloudAt) ? cloudAt : -1;
  if (cloud > local) return { from: 'cloud', send: false };
  return { from: 'local', send: local > cloud && local > 0 };
}

/** The line that tells the person why a name was refused. */
export function nameProblemMessage(problem) {
  if (problem === 'empty') return 'Type a name for the collection.';
  if (problem === 'taken') return 'You already have a collection with that name.';
  if (problem === 'full') return `You can have up to ${MAX_COLLECTIONS} collections. Delete one to make another.`;
  return '';
}
