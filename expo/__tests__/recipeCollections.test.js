import {
  MAX_COLLECTIONS, MAX_COLLECTION_NAME, MAX_RECIPES_IN_COLLECTION,
  addCollection, cleanCollectionName, collectionsOfRecipe, deleteCollection, isInCollection, nameProblem, nameProblemMessage,
  recipesInCollection, renameCollection, sanitizeCollections, setRecipeInCollection, whichCopy, withoutRecipe,
} from '../lib/recipeCollections';

const col = (id, name, recipeIds = []) => ({ id, name, recipeIds, createdAt: 1 });
const lots = (n) => Array.from({ length: n }, (_, i) => col(`c${i}`, `Collection ${i}`));

describe('cleanCollectionName', () => {
  it('trims, makes inner spaces single and cuts to the longest allowed', () => {
    expect(cleanCollectionName('  Week   night  ')).toBe('Week night');
    expect(cleanCollectionName('x'.repeat(100))).toHaveLength(MAX_COLLECTION_NAME);
    expect(cleanCollectionName(`${'x'.repeat(MAX_COLLECTION_NAME - 1)} y`)).toBe('x'.repeat(MAX_COLLECTION_NAME - 1));
  });

  it('gives an empty name for anything that is not text', () => {
    [null, undefined, 4, {}, []].forEach((v) => expect(cleanCollectionName(v)).toBe(''));
  });
});

describe('nameProblem', () => {
  const list = [col('a', 'Desserts'), col('b', 'Weeknight')];

  it('accepts a new name', () => {
    expect(nameProblem(list, 'Brunch')).toBeNull();
  });

  it('refuses an empty name and one of only spaces', () => {
    expect(nameProblem(list, '')).toBe('empty');
    expect(nameProblem(list, '   ')).toBe('empty');
    expect(nameProblem(list, undefined)).toBe('empty');
  });

  it('refuses a name another collection has, in any capitals and with extra spaces', () => {
    expect(nameProblem(list, 'desserts')).toBe('taken');
    expect(nameProblem(list, '  WEEKNIGHT ')).toBe('taken');
  });

  it('lets a collection keep its own name, or change only its capitals, when it is renamed', () => {
    expect(nameProblem(list, 'Desserts', 'a')).toBeNull();
    expect(nameProblem(list, 'DESSERTS', 'a')).toBeNull();
    expect(nameProblem(list, 'Weeknight', 'a')).toBe('taken');
  });

  it('refuses a new collection when the person already has the most allowed, but not a rename', () => {
    const full = lots(MAX_COLLECTIONS);
    expect(nameProblem(full, 'One more')).toBe('full');
    expect(nameProblem(full, 'Renamed', 'c3')).toBeNull();
    expect(nameProblem(lots(MAX_COLLECTIONS - 1), 'One more')).toBeNull();
  });

  it('copes with a list that is not a list', () => {
    expect(nameProblem(undefined, 'Brunch')).toBeNull();
    expect(nameProblem(null, '')).toBe('empty');
  });
});

describe('sanitizeCollections', () => {
  it('gives an empty list for anything that is not a list', () => {
    [null, undefined, 'x', 4, {}].forEach((v) => expect(sanitizeCollections(v)).toEqual([]));
  });

  it('keeps good collections as they are', () => {
    const good = [col('a', 'Desserts', ['r1', 'r2']), col('b', 'Weeknight')];
    expect(sanitizeCollections(good)).toEqual(good);
  });

  it('drops what is not a collection, one with no id or name, and a repeated id or name', () => {
    const out = sanitizeCollections([
      null, 'x', 4, {}, { id: 'n', name: '' }, { id: '', name: 'No id' }, { id: 7, name: 'Number id' },
      col('a', 'Desserts'), col('a', 'Same id'), col('b', 'desserts'), col('c', 'Brunch'),
    ]);
    expect(out.map((c) => c.id)).toEqual(['a', 'c']);
  });

  it('makes recipe ids strings, each once, and a missing list empty', () => {
    const out = sanitizeCollections([
      { id: 'a', name: 'A', recipeIds: ['r1', 'r1', 4, '', null, 'r2'] },
      { id: 'b', name: 'B' },
      { id: 'c', name: 'C', recipeIds: 'r1' },
    ]);
    expect(out[0].recipeIds).toEqual(['r1', 'r2']);
    expect(out[1].recipeIds).toEqual([]);
    expect(out[2].recipeIds).toEqual([]);
  });

  it('tidies names and gives a missing time of 0', () => {
    expect(sanitizeCollections([{ id: 'a', name: '  Week   night ', recipeIds: [] }])).toEqual([
      { id: 'a', name: 'Week night', recipeIds: [], createdAt: 0 },
    ]);
  });

  it('cuts the list and each collection to the most allowed', () => {
    expect(sanitizeCollections(lots(MAX_COLLECTIONS + 5))).toHaveLength(MAX_COLLECTIONS);
    const many = Array.from({ length: MAX_RECIPES_IN_COLLECTION + 20 }, (_, i) => `r${i}`);
    expect(sanitizeCollections([{ id: 'a', name: 'A', recipeIds: many }])[0].recipeIds).toHaveLength(MAX_RECIPES_IN_COLLECTION);
  });
});

describe('addCollection', () => {
  it('adds an empty collection at the end and leaves the list it was given alone', () => {
    const list = [col('a', 'Desserts')];
    const out = addCollection(list, '  Brunch ', 'b', 99);
    expect(out).toEqual([col('a', 'Desserts'), { id: 'b', name: 'Brunch', recipeIds: [], createdAt: 99 }]);
    expect(list).toHaveLength(1);
  });

  it('gives the same list back for a name that cannot be used or an id that is taken', () => {
    const list = [col('a', 'Desserts')];
    expect(addCollection(list, 'desserts', 'b')).toBe(list);
    expect(addCollection(list, '  ', 'b')).toBe(list);
    expect(addCollection(list, 'Brunch', 'a')).toBe(list);
    expect(addCollection(list, 'Brunch', '')).toBe(list);
  });

  it('starts a list from nothing', () => {
    expect(addCollection(undefined, 'Brunch', 'b', 5)).toEqual([{ id: 'b', name: 'Brunch', recipeIds: [], createdAt: 5 }]);
  });
});

describe('renameCollection', () => {
  const list = [col('a', 'Desserts', ['r1']), col('b', 'Weeknight')];

  it('renames one collection and keeps its recipes', () => {
    const out = renameCollection(list, 'a', ' Sweet  things ');
    expect(out[0]).toEqual({ id: 'a', name: 'Sweet things', recipeIds: ['r1'], createdAt: 1 });
    expect(out[1]).toBe(list[1]);
    expect(list[0].name).toBe('Desserts');
  });

  it('gives the same list back for a name that cannot be used or an id that is not there', () => {
    expect(renameCollection(list, 'a', 'weeknight')).toBe(list);
    expect(renameCollection(list, 'a', '')).toBe(list);
    expect(renameCollection(list, 'zzz', 'Fine')).toBe(list);
  });
});

describe('deleteCollection', () => {
  it('removes the collection and nothing else', () => {
    const list = [col('a', 'A', ['r1']), col('b', 'B', ['r1'])];
    const out = deleteCollection(list, 'a');
    expect(out).toEqual([list[1]]);
    expect(list).toHaveLength(2);
  });

  it('does nothing for an id that is not there', () => {
    expect(deleteCollection([col('a', 'A')], 'zzz')).toEqual([col('a', 'A')]);
    expect(deleteCollection(undefined, 'a')).toEqual([]);
  });
});

describe('setRecipeInCollection', () => {
  const list = [col('a', 'A', ['r1']), col('b', 'B')];

  it('puts a recipe in at the end, once', () => {
    const once = setRecipeInCollection(list, 'a', 'r2', true);
    expect(once[0].recipeIds).toEqual(['r1', 'r2']);
    expect(setRecipeInCollection(once, 'a', 'r2', true)[0].recipeIds).toEqual(['r1', 'r2']);
    expect(list[0].recipeIds).toEqual(['r1']);
  });

  it('takes a recipe out, and does nothing when it was not in', () => {
    expect(setRecipeInCollection(list, 'a', 'r1', false)[0].recipeIds).toEqual([]);
    expect(setRecipeInCollection(list, 'b', 'r1', false)[1].recipeIds).toEqual([]);
  });

  it('leaves the other collections alone, so a recipe can be in several', () => {
    const both = setRecipeInCollection(setRecipeInCollection(list, 'b', 'r1', true), 'a', 'r1', true);
    expect(both.map((c) => c.recipeIds)).toEqual([['r1'], ['r1']]);
  });

  it('ignores a missing recipe id, an unknown collection, and a collection that is full', () => {
    expect(setRecipeInCollection(list, 'a', '', true)).toBe(list);
    expect(setRecipeInCollection(list, 'zzz', 'r9', true)).toEqual(list);
    const full = [col('a', 'A', Array.from({ length: MAX_RECIPES_IN_COLLECTION }, (_, i) => `r${i}`))];
    expect(setRecipeInCollection(full, 'a', 'extra', true)[0].recipeIds).toHaveLength(MAX_RECIPES_IN_COLLECTION);
  });
});

describe('looking a recipe up', () => {
  const list = [col('a', 'A', ['r1', 'r2']), col('b', 'B', ['r2'])];

  it('says whether a recipe is in a collection', () => {
    expect(isInCollection(list, 'a', 'r1')).toBe(true);
    expect(isInCollection(list, 'b', 'r1')).toBe(false);
    expect(isInCollection(list, 'zzz', 'r1')).toBe(false);
    expect(isInCollection(undefined, 'a', 'r1')).toBe(false);
  });

  it('lists the collections a recipe is in', () => {
    expect(collectionsOfRecipe(list, 'r2').map((c) => c.id)).toEqual(['a', 'b']);
    expect(collectionsOfRecipe(list, 'r1').map((c) => c.id)).toEqual(['a']);
    expect(collectionsOfRecipe(list, 'r9')).toEqual([]);
    expect(collectionsOfRecipe(null, 'r1')).toEqual([]);
  });
});

describe('withoutRecipe', () => {
  it('takes the recipe out of every collection', () => {
    const list = [col('a', 'A', ['r1', 'r2']), col('b', 'B', ['r2']), col('c', 'C', ['r3'])];
    const out = withoutRecipe(list, 'r2');
    expect(out.map((c) => c.recipeIds)).toEqual([['r1'], [], ['r3']]);
    expect(out[2]).toBe(list[2]);
    expect(list[0].recipeIds).toEqual(['r1', 'r2']);
  });

  it('gives the very same list back when the recipe was in none, so nothing needs saving', () => {
    const list = [col('a', 'A', ['r1'])];
    expect(withoutRecipe(list, 'r9')).toBe(list);
  });
});

describe('recipesInCollection', () => {
  const saved = [{ id: 'r1' }, { id: 'r2' }, { id: 'r3' }];

  it('shows the saved recipes that are in the collection, in the order they are saved', () => {
    expect(recipesInCollection(col('a', 'A', ['r3', 'r1']), saved).map((r) => r.id)).toEqual(['r1', 'r3']);
  });

  it('leaves out one the collection remembers but that is no longer saved', () => {
    expect(recipesInCollection(col('a', 'A', ['r1', 'gone']), saved).map((r) => r.id)).toEqual(['r1']);
  });

  it('shows every saved recipe when there is no collection, and copes with bad input', () => {
    expect(recipesInCollection(null, saved)).toBe(saved);
    expect(recipesInCollection(null, undefined)).toEqual([]);
    expect(recipesInCollection(col('a', 'A', ['r1']), undefined)).toEqual([]);
    expect(recipesInCollection(col('a', 'A', ['r1']), [null, { id: 'r1' }]).map((r) => r.id)).toEqual(['r1']);
  });
});

describe('whichCopy', () => {
  it('keeps the account\'s copy when it is newer, and sends nothing', () => {
    expect(whichCopy(100, 200, true)).toEqual({ from: 'cloud', send: false });
  });

  it('keeps the phone\'s copy when it is newer, and sends it', () => {
    expect(whichCopy(300, 200, true)).toEqual({ from: 'local', send: true });
  });

  it('keeps the phone\'s copy on a tie and sends nothing', () => {
    expect(whichCopy(200, 200, true)).toEqual({ from: 'local', send: false });
  });

  it('sends the phone\'s copy when the account has none, but not an empty one that was never changed', () => {
    expect(whichCopy(300, undefined, false)).toEqual({ from: 'local', send: true });
    expect(whichCopy(0, undefined, false)).toEqual({ from: 'local', send: false });
  });

  it('takes the account\'s copy when the phone has never saved one', () => {
    expect(whichCopy(0, 50, true)).toEqual({ from: 'cloud', send: false });
    expect(whichCopy(undefined, 50, true)).toEqual({ from: 'cloud', send: false });
  });

  it('treats a cloud copy with no time as never changed', () => {
    expect(whichCopy(300, undefined, true)).toEqual({ from: 'local', send: true });
    expect(whichCopy(0, undefined, true)).toEqual({ from: 'local', send: false });
  });
});

describe('nameProblemMessage', () => {
  it('says what to do about each problem, and nothing for no problem', () => {
    expect(nameProblemMessage('empty')).toMatch(/type a name/i);
    expect(nameProblemMessage('taken')).toMatch(/already have a collection/i);
    expect(nameProblemMessage('full')).toContain(String(MAX_COLLECTIONS));
    expect(nameProblemMessage(null)).toBe('');
    expect(nameProblemMessage('missing')).toBe('');
  });
});
