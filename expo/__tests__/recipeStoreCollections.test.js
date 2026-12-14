jest.mock('../src/config/firebase', () => ({ db: {} }));
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(), addDoc: jest.fn(), getDocs: jest.fn(), query: jest.fn(),
  orderBy: jest.fn(), limit: jest.fn(),
  doc: jest.fn((...parts) => ({ path: parts.slice(1).join('/') })),
  deleteDoc: jest.fn(async () => undefined),
  getDoc: jest.fn(async () => ({ exists: () => false, data: () => undefined })),
  setDoc: jest.fn(async () => undefined),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getDoc, setDoc } from 'firebase/firestore';
import { useRecipeStore, STORAGE_KEYS } from '../store/recipeStore';

const store = () => useRecipeStore.getState();
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
const col = (id, name, recipeIds = [], createdAt = 1) => ({ id, name, recipeIds, createdAt });
const cloudDoc = (data) => ({ exists: () => !!data, data: () => data });
const saved = (key) => {
  const call = AsyncStorage.setItem.mock.calls.filter(([k]) => k === key).pop();
  return call ? JSON.parse(call[1]) : undefined;
};
const sentTo = (path) => setDoc.mock.calls.filter(([ref]) => ref.path === path).map(([, data]) => data);

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  AsyncStorage.getItem.mockReset().mockResolvedValue(null);
  AsyncStorage.setItem.mockClear().mockResolvedValue(undefined);
  getDoc.mockReset().mockResolvedValue(cloudDoc(undefined));
  setDoc.mockClear().mockResolvedValue(undefined);
  useRecipeStore.setState({
    savedRecipes: [{ id: 'r1', name: 'Pancakes', ingredients: [] }, { id: 'r2', name: 'Bread', ingredients: [] }],
    groceryList: [], collections: [], collectionsUpdatedAt: 0, collectionsLoaded: false,
  });
});
afterEach(() => { jest.restoreAllMocks(); });

describe('the key the phone keeps collections under', () => {
  it('is its own key, which logging out clears', () => {
    expect(STORAGE_KEYS.COLLECTIONS).toBe('@recipe_collections');
  });
});

describe('createCollection', () => {
  it('makes a collection, keeps it on the phone and sends it to the account', async () => {
    const result = store().createCollection('  Desserts ', 'u1');
    await flush();
    expect(result.ok).toBe(true);
    expect(result.collection).toMatchObject({ name: 'Desserts', recipeIds: [] });
    expect(store().collections).toHaveLength(1);
    expect(store().collectionsUpdatedAt).toBeGreaterThan(0);
    expect(saved('@recipe_collections')).toEqual({ collections: store().collections, updatedAt: store().collectionsUpdatedAt });
    expect(sentTo('users/u1/data/recipeCollections')).toEqual([{ collections: store().collections, updatedAt: store().collectionsUpdatedAt }]);
  });

  it('gives each collection its own id', () => {
    const a = store().createCollection('A', 'u1').collection;
    const b = store().createCollection('B', 'u1').collection;
    expect(a.id).not.toBe(b.id);
  });

  it('says why a name was refused and saves nothing', async () => {
    store().createCollection('Desserts', 'u1');
    await flush();
    AsyncStorage.setItem.mockClear();
    setDoc.mockClear();
    expect(store().createCollection('desserts', 'u1')).toEqual({ ok: false, reason: 'taken' });
    expect(store().createCollection('   ', 'u1')).toEqual({ ok: false, reason: 'empty' });
    await flush();
    expect(store().collections).toHaveLength(1);
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(setDoc).not.toHaveBeenCalled();
  });

  it('keeps the collection on the phone only when nobody is signed in', async () => {
    store().createCollection('Desserts');
    await flush();
    expect(saved('@recipe_collections').collections).toHaveLength(1);
    expect(setDoc).not.toHaveBeenCalled();
  });

  it('keeps the collection even when saving to the account fails, and says so in the log only', async () => {
    setDoc.mockRejectedValue(new Error('offline'));
    const result = store().createCollection('Desserts', 'u1');
    await flush();
    expect(result.ok).toBe(true);
    expect(store().collections).toHaveLength(1);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('account failed'), 'offline');
  });

  it('keeps the collection when saving to the phone fails', async () => {
    AsyncStorage.setItem.mockRejectedValue(new Error('full'));
    expect(store().createCollection('Desserts', 'u1').ok).toBe(true);
    await flush();
    expect(store().collections).toHaveLength(1);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('phone failed'), 'full');
  });
});

describe('renameCollection and deleteCollection', () => {
  beforeEach(() => {
    useRecipeStore.setState({ collections: [col('a', 'Desserts', ['r1']), col('b', 'Weeknight')], collectionsUpdatedAt: 5 });
  });

  it('renames, keeps the recipes, and saves', async () => {
    expect(store().renameCollection('a', 'Sweet', 'u1')).toEqual({ ok: true });
    await flush();
    expect(store().collections[0]).toMatchObject({ id: 'a', name: 'Sweet', recipeIds: ['r1'] });
    expect(store().collectionsUpdatedAt).toBeGreaterThan(5);
    expect(sentTo('users/u1/data/recipeCollections')).toHaveLength(1);
  });

  it('refuses a name in use, an empty name and a collection that is gone', async () => {
    expect(store().renameCollection('a', 'weeknight', 'u1')).toEqual({ ok: false, reason: 'taken' });
    expect(store().renameCollection('a', ' ', 'u1')).toEqual({ ok: false, reason: 'empty' });
    expect(store().renameCollection('zzz', 'Fine', 'u1')).toEqual({ ok: false, reason: 'missing' });
    await flush();
    expect(store().collectionsUpdatedAt).toBe(5);
    expect(setDoc).not.toHaveBeenCalled();
  });

  it('lets a collection change only its capitals', () => {
    expect(store().renameCollection('a', 'DESSERTS', 'u1')).toEqual({ ok: true });
    expect(store().collections[0].name).toBe('DESSERTS');
  });

  it('deletes a collection and leaves the saved recipes alone', async () => {
    expect(store().deleteCollection('a', 'u1')).toEqual({ ok: true });
    await flush();
    expect(store().collections.map((c) => c.id)).toEqual(['b']);
    expect(store().savedRecipes.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(sentTo('users/u1/data/recipeCollections')[0].collections).toHaveLength(1);
  });

  it('says so when the collection is already gone', () => {
    expect(store().deleteCollection('zzz', 'u1')).toEqual({ ok: false, reason: 'missing' });
  });

  it('can delete the last collection and save the empty list', async () => {
    store().deleteCollection('a', 'u1');
    store().deleteCollection('b', 'u1');
    await flush();
    expect(store().collections).toEqual([]);
    expect(saved('@recipe_collections').collections).toEqual([]);
  });
});

describe('setRecipeInCollection', () => {
  beforeEach(() => {
    useRecipeStore.setState({ collections: [col('a', 'Desserts'), col('b', 'Weeknight', ['r1'])], collectionsUpdatedAt: 5 });
  });

  it('puts a recipe in a collection and saves', async () => {
    expect(store().setRecipeInCollection('a', 'r1', true, 'u1')).toEqual({ ok: true });
    await flush();
    expect(store().collections[0].recipeIds).toEqual(['r1']);
    expect(store().collections[1].recipeIds).toEqual(['r1']);
    expect(sentTo('users/u1/data/recipeCollections')).toHaveLength(1);
  });

  it('takes a recipe out of one collection only', () => {
    store().setRecipeInCollection('b', 'r1', false, 'u1');
    expect(store().collections[1].recipeIds).toEqual([]);
  });

  it('does not save again when nothing changed', async () => {
    expect(store().setRecipeInCollection('b', 'r1', true, 'u1')).toEqual({ ok: false, reason: 'unchanged' });
    expect(store().setRecipeInCollection('a', 'r1', false, 'u1')).toEqual({ ok: false, reason: 'unchanged' });
    expect(store().setRecipeInCollection('zzz', 'r1', true, 'u1')).toEqual({ ok: false, reason: 'unchanged' });
    await flush();
    expect(store().collectionsUpdatedAt).toBe(5);
    expect(setDoc).not.toHaveBeenCalled();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });
});

describe('removing a saved recipe', () => {
  it('takes it out of its collections and saves them', async () => {
    useRecipeStore.setState({ collections: [col('a', 'Desserts', ['r1', 'r2']), col('b', 'Weeknight', ['r1'])], collectionsUpdatedAt: 5 });
    await store().removeRecipe('r1', 'u1');
    await flush();
    expect(store().collections.map((c) => c.recipeIds)).toEqual([['r2'], []]);
    expect(sentTo('users/u1/data/recipeCollections')).toHaveLength(1);
    expect(saved('@recipe_collections').collections.map((c) => c.recipeIds)).toEqual([['r2'], []]);
  });

  it('does not touch the collections when the recipe was in none', async () => {
    useRecipeStore.setState({ collections: [col('a', 'Desserts', ['r2'])], collectionsUpdatedAt: 5 });
    await store().removeRecipe('r1', 'u1');
    await flush();
    expect(store().collectionsUpdatedAt).toBe(5);
    expect(sentTo('users/u1/data/recipeCollections')).toEqual([]);
  });
});

describe('loadCollections', () => {
  it('reads what the phone kept', async () => {
    AsyncStorage.getItem.mockResolvedValue(JSON.stringify({ collections: [col('a', 'Desserts', ['r1'])], updatedAt: 50 }));
    await store().loadCollections();
    expect(AsyncStorage.getItem).toHaveBeenCalledWith('@recipe_collections');
    expect(store().collections).toEqual([col('a', 'Desserts', ['r1'])]);
    expect(store().collectionsUpdatedAt).toBe(50);
    expect(store().collectionsLoaded).toBe(true);
    expect(getDoc).not.toHaveBeenCalled();
  });

  it('reads the phone\'s copy once, however many screens ask', async () => {
    await store().loadCollections();
    await store().loadCollections();
    await store().loadCollections();
    expect(AsyncStorage.getItem).toHaveBeenCalledTimes(1);
  });

  it('starts empty when the phone kept nothing, and when what it kept is damaged', async () => {
    await store().loadCollections();
    expect(store().collections).toEqual([]);
    useRecipeStore.setState({ collectionsLoaded: false });
    AsyncStorage.getItem.mockResolvedValue('{not json');
    await store().loadCollections();
    expect(store().collections).toEqual([]);
    expect(store().collectionsLoaded).toBe(false);
  });

  it('drops anything in the saved copy that is not a collection', async () => {
    AsyncStorage.getItem.mockResolvedValue(JSON.stringify({ collections: [col('a', 'Desserts'), { nonsense: true }, null], updatedAt: 9 }));
    await store().loadCollections();
    expect(store().collections.map((c) => c.id)).toEqual(['a']);
  });

  it('takes the account\'s copy when it is newer, and keeps it on the phone', async () => {
    AsyncStorage.getItem.mockResolvedValue(JSON.stringify({ collections: [col('a', 'Old')], updatedAt: 50 }));
    getDoc.mockResolvedValue(cloudDoc({ collections: [col('c', 'From another phone', ['r2'])], updatedAt: 90 }));
    await store().loadCollections('u1');
    await flush();
    expect(getDoc.mock.calls[0][0].path).toBe('users/u1/data/recipeCollections');
    expect(store().collections.map((c) => c.name)).toEqual(['From another phone']);
    expect(store().collectionsUpdatedAt).toBe(90);
    expect(saved('@recipe_collections')).toEqual({ collections: [col('c', 'From another phone', ['r2'])], updatedAt: 90 });
    expect(setDoc).not.toHaveBeenCalled();
  });

  it('keeps the phone\'s copy when it is newer and sends it to the account', async () => {
    AsyncStorage.getItem.mockResolvedValue(JSON.stringify({ collections: [col('a', 'Newer')], updatedAt: 200 }));
    getDoc.mockResolvedValue(cloudDoc({ collections: [col('c', 'Older')], updatedAt: 90 }));
    await store().loadCollections('u1');
    await flush();
    expect(store().collections.map((c) => c.name)).toEqual(['Newer']);
    expect(sentTo('users/u1/data/recipeCollections')).toEqual([{ collections: [col('a', 'Newer')], updatedAt: 200 }]);
  });

  it('sends the phone\'s collections to an account that has none yet', async () => {
    AsyncStorage.getItem.mockResolvedValue(JSON.stringify({ collections: [col('a', 'Desserts')], updatedAt: 70 }));
    await store().loadCollections('u1');
    await flush();
    expect(sentTo('users/u1/data/recipeCollections')).toEqual([{ collections: [col('a', 'Desserts')], updatedAt: 70 }]);
  });

  it('sends nothing for a person who has never made a collection', async () => {
    await store().loadCollections('u1');
    await flush();
    expect(setDoc).not.toHaveBeenCalled();
    expect(store().collections).toEqual([]);
  });

  it('does not read the account when nobody is signed in', async () => {
    await store().loadCollections(undefined);
    expect(getDoc).not.toHaveBeenCalled();
  });

  it('keeps what is on the phone when the account cannot be read', async () => {
    AsyncStorage.getItem.mockResolvedValue(JSON.stringify({ collections: [col('a', 'Desserts')], updatedAt: 70 }));
    getDoc.mockRejectedValue(new Error('offline'));
    await expect(store().loadCollections('u1')).resolves.toBeUndefined();
    expect(store().collections.map((c) => c.name)).toEqual(['Desserts']);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('loadCollections'), 'offline');
  });

  it('keeps a change made while the phone\'s copy was being read', async () => {
    let finishRead;
    AsyncStorage.getItem.mockReturnValue(new Promise((resolve) => { finishRead = resolve; }));
    const loading = store().loadCollections();
    store().createCollection('Made while loading');
    finishRead(JSON.stringify({ collections: [col('a', 'Old copy')], updatedAt: 50 }));
    await loading;
    expect(store().collections.map((c) => c.name)).toEqual(['Made while loading']);
  });
});
