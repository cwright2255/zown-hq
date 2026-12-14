import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildGroceryItems, mergeGroceryItems } from '@/lib/groceryList';
import { scaleRecipe } from '@/lib/recipeScale';
import { db } from '../src/config/firebase';
import { collection, addDoc, getDocs, getDoc, setDoc, query, orderBy, limit, doc, deleteDoc } from 'firebase/firestore';
import {
  addCollection, deleteCollection, nameProblem, renameCollection, sanitizeCollections, setRecipeInCollection, whichCopy, withoutRecipe,
} from '@/lib/recipeCollections';

// Exported so lib/logOut.js removes exactly these.
export const STORAGE_KEYS = {
  RECIPES: '@recipes_saved',
  GROCERY_LIST: '@grocery_list',
  // The person's collections of saved recipes, and when they were last changed (lib/recipeCollections.js)
  COLLECTIONS: '@recipe_collections'
};

// A new id for each grocery line, unique even for lines made in the same millisecond.
let groceryIdSeq = 0;
const newGroceryId = () => `grocery_${Date.now().toString(36)}_${groceryIdSeq++}`;

// The same for a collection.
let collectionIdSeq = 0;
const newCollectionId = () => `collection_${Date.now().toString(36)}_${collectionIdSeq++}`;

// The collections are one document in the person's account (users/{uid}/data/recipeCollections, which the owner may write) next to the
// copy on the phone. Saving to the account is best effort: a failure is logged and the phone's copy stands, and the next load sends it.
const writeCollectionsToAccount = (uid, collections, updatedAt) => {
  if (!uid) return;
  Promise.resolve()
    .then(() => setDoc(doc(db, 'users', uid, 'data', 'recipeCollections'), { collections, updatedAt }))
    .catch((e) => console.warn('[recipeStore] saving collections to the account failed:', e?.message));
};
const writeCollectionsToPhone = (collections, updatedAt) => {
  Promise.resolve()
    .then(() => AsyncStorage.setItem(STORAGE_KEYS.COLLECTIONS, JSON.stringify({ collections, updatedAt })))
    .catch((e) => console.warn('[recipeStore] saving collections to the phone failed:', e?.message));
};

export const useRecipeStore = create((set, get) => ({
  savedRecipes: [],
  groceryList: [],
  groceryLoaded: false,
  isLoading: false,
  error: null,

  // Collections of saved recipes. collectionsUpdatedAt is when they last changed (ms), which decides whether the phone's copy or the
  // account's is the newer one.
  collections: [],
  collectionsUpdatedAt: 0,
  collectionsLoaded: false,

  // Real cloud sync — previously this store was AsyncStorage-only, meaning
  // a recipe imported on one device (including via the share-to-app flow)
  // never showed up on another. Matches the subcollection pattern used for
  // workouts/bodyScans/formSessions elsewhere in the app.
  loadRecipes: async (uid) => {
    if (!uid) return;
    try {
      const q = query(collection(db, 'users', uid, 'recipes'), orderBy('dateAdded', 'desc'), limit(200));
      const snap = await getDocs(q);
      const cloudRecipes = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      // Merge rather than replace — anything saved locally before this sync
      // existed (or while offline) isn't silently dropped.
      const { savedRecipes } = get();
      const localOnlyIds = new Set(cloudRecipes.map((r) => r.id));
      const merged = [...cloudRecipes, ...savedRecipes.filter((r) => !localOnlyIds.has(r.id))];
      set({ savedRecipes: merged });
    } catch (e) {
      console.warn('[recipeStore] loadRecipes error:', e?.message);
    }
  },

  addRecipe: async (recipeData, uid) => {
    try {
      set({ isLoading: true, error: null });

      const newRecipe = {
        id: Date.now().toString(),
        name: recipeData.name,
        title: recipeData.name,
        description: recipeData.description,
        prepTime: recipeData.prepTime || 30,
        cookTime: recipeData.cookTime || 30,
        servings: recipeData.servings || 4,
        difficulty: recipeData.difficulty || 'medium',
        category: recipeData.category || 'dinner',
        tags: recipeData.tags || [],
        dietaryTags: recipeData.dietaryTags || [],
        imageUrl: recipeData.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500',
        image: recipeData.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500',
        ingredients: recipeData.ingredients,
        instructions: recipeData.instructions,
        // Real per-recipe estimate from the AI extraction when available
        // (see services/recipeExtractionService.js's prompt) — this used to
        // be hardcoded to the same {400, 25, 30, 15, 5} for every recipe
        // regardless of what it actually was. `hasNutritionEstimate` lets
        // the UI show an honest "not available" state instead of a
        // precise-looking number for recipes the AI couldn't estimate.
        nutrition: recipeData.nutrition || null,
        hasNutritionEstimate: !!recipeData.nutrition,
        calories: recipeData.nutrition?.calories ?? null,
        protein: recipeData.nutrition?.protein ?? null,
        carbs: recipeData.nutrition?.carbs ?? null,
        fat: recipeData.nutrition?.fat ?? null,
        rating: 4.5,
        reviewCount: 0,
        dateAdded: new Date().toISOString(),
        sourceUrl: recipeData.sourceUrl,
        sourcePlatform: recipeData.sourcePlatform,
        // The Spoonacular id when it came from the Recipes tab, so that tab can show it as saved.
        sourceId: recipeData.sourceId ?? null,
        author: recipeData.author,
        isFavorite: false,
        addedToGroceryList: false
      };

      const { savedRecipes } = get();

      let saved = newRecipe;
      if (uid) {
        try {
          const sanitized = Object.fromEntries(
            Object.entries(newRecipe).map(([k, v]) => [k, v === undefined ? null : v])
          );
          const ref = await addDoc(collection(db, 'users', uid, 'recipes'), sanitized);
          saved = { ...newRecipe, id: ref.id };
        } catch (e) {
          console.warn('[recipeStore] Firestore save failed, kept locally only:', e?.message);
        }
      }

      const updatedRecipes = [...savedRecipes, saved];

      set({ savedRecipes: updatedRecipes, isLoading: false });
      await get().saveData();

      console.log('Recipe added successfully:', saved.name);
      return saved;
    } catch (error) {
      console.error('Error adding recipe:', error);
      set({ error: 'Failed to add recipe', isLoading: false });
      return null;
    }
  },

  removeRecipe: (recipeId, uid) => {
    const { savedRecipes } = get();
    const updatedRecipes = savedRecipes.filter((recipe) => recipe.id !== recipeId);
    set({ savedRecipes: updatedRecipes });
    get().saveData();
    // A recipe that is no longer saved leaves its collections too.
    const { collections } = get();
    const trimmed = withoutRecipe(collections, recipeId);
    if (trimmed !== collections) get().changeCollections(trimmed, uid);
    if (uid) {
      deleteDoc(doc(db, 'users', uid, 'recipes', recipeId)).catch((e) =>
        console.warn('[recipeStore] Firestore delete failed:', e?.message)
      );
    }
  },

  // ---- collections -------------------------------------------------------------------------------------------------------------

  // Keeps a new list of collections: in memory, on the phone, and in the account.
  changeCollections: (next, uid) => {
    const updatedAt = Date.now();
    set({ collections: next, collectionsUpdatedAt: updatedAt });
    writeCollectionsToPhone(next, updatedAt);
    writeCollectionsToAccount(uid, next, updatedAt);
  },

  // Reads the collections kept on the phone, once, then compares them with the account's and keeps the newer. A change made while this was
  // reading is the newer one and is kept.
  loadCollections: async (uid) => {
    try {
      if (!get().collectionsLoaded) {
        const before = get().collectionsUpdatedAt;
        const raw = await AsyncStorage.getItem(STORAGE_KEYS.COLLECTIONS);
        const saved = raw ? JSON.parse(raw) : null;
        if (saved && get().collectionsUpdatedAt === before) {
          set({ collections: sanitizeCollections(saved.collections), collectionsUpdatedAt: Number(saved.updatedAt) || 0 });
        }
        set({ collectionsLoaded: true });
      }
      if (!uid) return;
      const snap = await getDoc(doc(db, 'users', uid, 'data', 'recipeCollections'));
      const cloud = snap && snap.exists() ? snap.data() : null;
      const { collections, collectionsUpdatedAt } = get();
      const pick = whichCopy(collectionsUpdatedAt, cloud && cloud.updatedAt, !!cloud);
      if (pick.from === 'cloud') {
        const list = sanitizeCollections(cloud.collections);
        const at = Number(cloud.updatedAt) || 0;
        set({ collections: list, collectionsUpdatedAt: at });
        writeCollectionsToPhone(list, at);
      } else if (pick.send) {
        writeCollectionsToAccount(uid, collections, collectionsUpdatedAt);
      }
    } catch (e) {
      console.warn('[recipeStore] loadCollections error:', e?.message);
    }
  },

  // Each of these gives { ok: true } or { ok: false, reason } so the screen can say what went wrong.
  createCollection: (name, uid) => {
    const { collections } = get();
    const reason = nameProblem(collections, name);
    if (reason) return { ok: false, reason };
    const id = newCollectionId();
    const next = addCollection(collections, name, id);
    get().changeCollections(next, uid);
    return { ok: true, collection: next.find((c) => c.id === id) };
  },

  renameCollection: (id, name, uid) => {
    const { collections } = get();
    if (!collections.some((c) => c.id === id)) return { ok: false, reason: 'missing' };
    const reason = nameProblem(collections, name, id);
    if (reason) return { ok: false, reason };
    get().changeCollections(renameCollection(collections, id, name), uid);
    return { ok: true };
  },

  deleteCollection: (id, uid) => {
    const { collections } = get();
    if (!collections.some((c) => c.id === id)) return { ok: false, reason: 'missing' };
    get().changeCollections(deleteCollection(collections, id), uid);
    return { ok: true };
  },

  setRecipeInCollection: (collectionId, recipeId, inside, uid) => {
    const { collections } = get();
    const next = setRecipeInCollection(collections, collectionId, recipeId, inside);
    if (next === collections || JSON.stringify(next) === JSON.stringify(collections)) return { ok: false, reason: 'unchanged' };
    get().changeCollections(next, uid);
    return { ok: true };
  },

  toggleFavorite: (recipeId) => {
    const { savedRecipes } = get();
    const updatedRecipes = savedRecipes.map((recipe) =>
    recipe.id === recipeId ? { ...recipe, isFavorite: !recipe.isFavorite } : recipe
    );
    set({ savedRecipes: updatedRecipes });
    get().saveData();
  },

  updateRecipe: (recipeId, updates) => {
    const { savedRecipes } = get();
    const updatedRecipes = savedRecipes.map((recipe) =>
    recipe.id === recipeId ? { ...recipe, ...updates } : recipe
    );
    set({ savedRecipes: updatedRecipes });
    get().saveData();
  },

  // Adds the ingredients of these recipes to the grocery list. What is already
  // on the list stays (with its ticks); an ingredient two recipes share becomes
  // one line, and a recipe that is already counted is not added twice.
  // `factors` is how many times each recipe is made, by recipe id ({ r1: 2 } is
  // double); a recipe that is not in it counts once.
  generateGroceryList: (recipeIds, factors) => {
    const { savedRecipes, groceryList } = get();
    const selectedRecipes = savedRecipes
      .filter((recipe) => recipeIds.includes(recipe.id))
      .map((recipe) => scaleRecipe(recipe, (factors || {})[recipe.id]));
    const merged = mergeGroceryItems(groceryList, buildGroceryItems(selectedRecipes), newGroceryId);
    set({ groceryList: merged });
    get().saveData();
  },

  // `factor` is how many times the recipe is made (2 for double the servings).
  addToGroceryList: (recipeId, factor) => {
    const { savedRecipes } = get();
    get().generateGroceryList([recipeId], { [recipeId]: factor });

    // Mark recipe as added to grocery list
    const updatedRecipes = savedRecipes.map((recipe) =>
    recipe.id === recipeId ? { ...recipe, addedToGroceryList: true } : recipe
    );
    set({ savedRecipes: updatedRecipes });
    get().saveData();
  },

  removeFromGroceryList: (recipeId) => {
    const { groceryList, savedRecipes } = get();
    const recipe = savedRecipes.find((r) => r.id === recipeId);

    if (recipe) {
      // Remove items that only belong to this recipe
      const updatedGroceryList = groceryList.filter((item) =>
      !item.recipes.includes(recipe.name) || item.recipes.length > 1
      ).map((item) => ({
        ...item,
        recipes: item.recipes.filter((recipeName) => recipeName !== recipe.name)
      }));

      // Mark recipe as removed from grocery list
      const updatedRecipes = savedRecipes.map((r) =>
      r.id === recipeId ? { ...r, addedToGroceryList: false } : r
      );

      set({ groceryList: updatedGroceryList, savedRecipes: updatedRecipes });
      get().saveData();
    }
  },

  toggleGroceryItem: (itemId) => {
    const { groceryList } = get();
    const updatedList = groceryList.map((item) =>
    item.id === itemId ? { ...item, checked: !item.checked } : item
    );
    set({ groceryList: updatedList });
    get().saveData();
  },

  clearGroceryList: () => {
    const { savedRecipes } = get();
    const updatedRecipes = savedRecipes.map((recipe) => ({
      ...recipe,
      addedToGroceryList: false
    }));

    set({ groceryList: [], savedRecipes: updatedRecipes });
    get().saveData();
  },

  removeGroceryItem: (itemId) => {
    const { groceryList } = get();
    const updatedList = groceryList.filter((item) => item.id !== itemId);
    set({ groceryList: updatedList });
    get().saveData();
  },

  // Reads just the grocery list back from the phone (the recipes themselves come
  // from the cloud), once. Anything added while it was reading is kept.
  loadGroceryList: async () => {
    if (get().groceryLoaded) return;
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEYS.GROCERY_LIST);
      const parsed = raw ? JSON.parse(raw) : [];
      const stored = Array.isArray(parsed) ? parsed : [];
      const current = get().groceryList;
      set({
        groceryList: current.length ? mergeGroceryItems(stored, current, newGroceryId) : stored,
        groceryLoaded: true
      });
    } catch (error) {
      console.error('Error loading grocery list:', error);
    }
  },

  loadData: async () => {
    try {
      set({ isLoading: true });

      const [recipesData, groceryData] = await Promise.all([
      AsyncStorage.getItem(STORAGE_KEYS.RECIPES),
      AsyncStorage.getItem(STORAGE_KEYS.GROCERY_LIST)]
      );

      const savedRecipes = recipesData ? JSON.parse(recipesData) : [];
      const groceryList = groceryData ? JSON.parse(groceryData) : [];

      set({ savedRecipes, groceryList, isLoading: false });
    } catch (error) {
      console.error('Error loading recipe data:', error);
      set({ error: 'Failed to load data', isLoading: false });
    }
  },

  saveData: async () => {
    try {
      const { savedRecipes, groceryList } = get();

      await Promise.all([
      AsyncStorage.setItem(STORAGE_KEYS.RECIPES, JSON.stringify(savedRecipes)),
      AsyncStorage.setItem(STORAGE_KEYS.GROCERY_LIST, JSON.stringify(groceryList))]
      );
    } catch (error) {
      console.error('Error saving recipe data:', error);
    }
  }
}));
