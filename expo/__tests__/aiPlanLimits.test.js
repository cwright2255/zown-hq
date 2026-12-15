// What each plan allows, on the server (functions/src/index.js with functions/src/aiQuota.js): the monthly AI messages through postLLM,
// the Pro workout plans and the Legend body-scan insight. index.js is loaded with the Firebase packages and OpenAI replaced by small
// fakes, so nothing leaves the test.

jest.mock('firebase-admin/app', () => ({ initializeApp: jest.fn() }), { virtual: true });
jest.mock('firebase-admin/firestore', () => ({ getFirestore: () => global.__db, FieldValue: { serverTimestamp: () => 'ts' } }), { virtual: true });
jest.mock('firebase-admin/messaging', () => ({ getMessaging: () => ({}) }), { virtual: true });
jest.mock('firebase-admin/auth', () => ({ getAuth: () => ({}) }), { virtual: true });
jest.mock('firebase-admin/storage', () => ({ getStorage: () => ({ bucket: () => ({}) }) }), { virtual: true });
jest.mock('firebase-functions/v2/https', () => {
  class HttpsError extends Error {
    constructor(code, message, details) { super(message); this.code = code; this.details = details; }
  }
  return { onCall: (opts, handler) => Object.assign(handler, { __opts: opts }), onRequest: (opts, handler) => handler, HttpsError };
}, { virtual: true });
jest.mock('firebase-functions/v2/firestore', () => ({ onDocumentCreated: (opts, handler) => handler, onDocumentDeleted: (opts, handler) => handler }), { virtual: true });
jest.mock('firebase-functions/params', () => ({ defineSecret: (name) => ({ name, value: () => 'secret-' + name }) }), { virtual: true });
jest.mock('openai', () => ({
  __esModule: true,
  default: class OpenAI {
    constructor() { this.chat = { completions: { create: (...args) => global.__create(...args) } }; }
  },
}), { virtual: true });
jest.mock('../functions/src/accountErasure.js', () => ({ eraseUserAccount: jest.fn() }));

const AUTH = { uid: 'u1' };
const FREE = null;
const PRO = { tier: 'pro', status: 'active', expiresAt: null };
const LEGEND = { tier: 'legend', status: 'active', expiresAt: null };

let fns;
const call = (name, data, auth = AUTH) => fns[name]({ auth, data });
const isGateCall = (args) => String(args.messages?.[0]?.content).startsWith('You are the topic check');
const reply = (content) => ({ choices: [{ message: { content } }] });
const mainCalls = () => global.__create.mock.calls.map((c) => c[0]).filter((a) => !isGateCall(a));
// The comments the app asks for by itself ('insight') are counted by the day; the messages a person sends (Coach and helpers together) by the month.
const used = (bucket = 'coach') => (['coach', 'assist'].includes(bucket)
  ? (global.__docs.get('aiUsage/u1_' + global.__month) || {}).messages
  : (global.__docs.get('aiUsage/u1_' + global.__today) || {})[bucket]) || 0;
const setMonth = (messages) => global.__docs.set('aiUsage/u1_' + global.__month, { uid: 'u1', month: global.__month, messages });
// Message pack (or Premium Pass) messages: what a free person's messages come from.
const WALLET = 'users/u1/data/premiumRewards';
const packMessages = (n) => global.__docs.set(WALLET, { aiMessages: n });
const packLeft = () => (global.__docs.get(WALLET) || {}).aiMessages;

const ask = (kind) => call('postLLM', { messages: [{ role: 'user', content: 'How much protein should I eat?' }], ...(kind ? { kind } : {}) });
const failure = async (promise) => { try { await promise; } catch (e) { return e; } throw new Error('expected a failure'); };

// Firestore with documents in a map, doc().get(), transactions one at a time, collection().add for saved recommendations, and enough
// of batch() for the challenge generator.
const fakeDb = (plan) => {
  const docs = new Map();
  if (plan) docs.set('entitlements/u1', plan);
  global.__docs = docs;
  let queue = Promise.resolve();
  const ref = (path) => ({ path, get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }) });
  const query = { where: () => query, limit: () => query, get: async () => ({ empty: true, docs: [], size: 0 }) };
  global.__saved = [];
  global.__db = {
    doc: ref,
    collection: () => ({ ...query, add: async (data) => { global.__saved.push(data); return { id: 'rec1' }; }, doc: () => ({ id: 'doc1' }) }),
    batch: () => ({ set: () => {}, commit: async () => {} }),
    runTransaction: (fn) => {
      const run = queue.then(() => fn({
        get: async (r) => r.get(),
        set: (r, data, opts) => docs.set(r.path, opts && opts.merge ? { ...docs.get(r.path), ...data } : data),
      }));
      queue = run.catch(() => {});
      return run;
    },
  };
};

const fakeModels = ({ allowed = true, answer = 'Here you go.' } = {}) => {
  global.__create = jest.fn(async (args) => (isGateCall(args) ? reply(JSON.stringify({ allowed })) : reply(answer)));
};

beforeEach(() => {
  jest.resetModules();
  global.__today = require('../lib/entitlements').aiDayKey(new Date());
  global.__month = require('../lib/entitlements').aiMonthKey(new Date());
  fns = require('../functions/src/index.js');
  fakeModels();
  fakeDb(FREE);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => { jest.restoreAllMocks(); delete global.__create; delete global.__db; delete global.__docs; delete global.__saved; delete global.__today; delete global.__month; });

describe('postLLM: the monthly AI messages', () => {
  it('turns a free person\'s Coach message away, since Free includes none, and never reaches the AI', async () => {
    const before = global.__create.mock.calls.length;
    const error = await failure(ask());
    expect(error.code).toBe('resource-exhausted');
    expect(error.message).toBe('This month\'s coach AI messages are used up');
    expect(error.details).toEqual({ reason: 'ai_limit', bucket: 'coach', limit: 0, tier: 'free' });
    expect(global.__create.mock.calls.length).toBe(before);
    expect(used()).toBe(0);
  });

  it('answers a free person from their message pack, one message each, and counts nothing against a month', async () => {
    packMessages(3);
    for (let i = 1; i <= 3; i += 1) {
      expect(await ask()).toEqual({ completion: 'Here you go.' });
      expect(packLeft()).toBe(3 - i);
    }
    expect(used()).toBe(0);
    const error = await failure(ask());
    expect(error.details).toEqual({ reason: 'ai_limit', bucket: 'coach', limit: 0, tier: 'free' });
    expect(packLeft()).toBe(0);
  });

  it('lets a free person\'s pack messages pay for the other helpers too, when the request says it is one', async () => {
    packMessages(2);
    expect(await ask('assist')).toEqual({ completion: 'Here you go.' });
    expect(await ask('coach')).toEqual({ completion: 'Here you go.' });
    const error = await failure(ask('assist'));
    expect(error.details).toEqual({ reason: 'ai_limit', bucket: 'assist', limit: 0, tier: 'free' });
  });

  it('answers Pro from the month first, then from a pack, and the count does not move while a pack pays', async () => {
    fakeDb(PRO);
    packMessages(2);
    setMonth(299);
    expect(await ask()).toEqual({ completion: 'Here you go.' });
    expect(used()).toBe(300);
    expect(packLeft()).toBe(2);
    expect(await ask()).toEqual({ completion: 'Here you go.' });
    expect(used()).toBe(300);
    expect(packLeft()).toBe(1);
  });

  it('turns Pro away at 300 with a limit error that says what the limit was, when there is no pack', async () => {
    fakeDb(PRO);
    setMonth(300);
    const before = global.__create.mock.calls.length;
    const error = await failure(ask());
    expect(error.details).toEqual({ reason: 'ai_limit', bucket: 'coach', limit: 300, tier: 'pro' });
    expect(global.__create.mock.calls.length).toBe(before);
    expect(used()).toBe(300);
  });

  it('turns a free person away from recipe import, says it needs Pro, and neither reaches the AI nor uses a pack message', async () => {
    packMessages(5);
    const before = global.__create.mock.calls.length;
    const error = await failure(ask('recipe'));
    expect(error.code).toBe('permission-denied');
    expect(error.message).toBe('Recipe import needs Pro');
    expect(error.details).toEqual({ reason: 'plan_required', feature: 'recipeImport', needs: 'pro', tier: 'free' });
    expect(global.__create.mock.calls.length).toBe(before);
    expect(packLeft()).toBe(5);
  });

  it('turns a free person away from the meal photo scan the same way', async () => {
    packMessages(5);
    const before = global.__create.mock.calls.length;
    const error = await failure(ask('mealScan'));
    expect(error.code).toBe('permission-denied');
    expect(error.message).toBe('Meal photo scan needs Pro');
    expect(error.details).toEqual({ reason: 'plan_required', feature: 'mealPhotoScan', needs: 'pro', tier: 'free' });
    expect(global.__create.mock.calls.length).toBe(before);
    expect(packLeft()).toBe(5);
  });

  it('turns away a person whose Pro plan has ended, from both', async () => {
    fakeDb({ ...PRO, status: 'expired' });
    await expect(ask('recipe')).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(ask('mealScan')).rejects.toMatchObject({ code: 'permission-denied' });
    expect(used('assist')).toBe(0);
  });

  it('counts a meal photo scan against the same month as the Coach, for Pro and for Legend', async () => {
    for (const plan of [PRO, LEGEND]) {
      fakeDb(plan);
      expect(await ask('mealScan')).toEqual({ completion: 'Here you go.' });
      expect(await ask('coach')).toEqual({ completion: 'Here you go.' });
      expect(used()).toBe(2);
    }
  });

  it('shares Pro\'s 300 between the Coach, recipe import, the meal photo scan and the other helpers', async () => {
    fakeDb(PRO);
    fakeModels({ answer: JSON.stringify({ name: 'Soup', ingredients: ['water'], instructions: ['Boil'] }) });
    setMonth(295);
    for (let i = 0; i < 2; i += 1) await ask('assist');
    await ask('recipe');
    await ask('mealScan');
    await ask('coach');
    expect(used()).toBe(300);
    const error = await failure(ask('recipe'));
    expect(error.details).toEqual({ reason: 'ai_limit', bucket: 'assist', limit: 300, tier: 'pro' });
    await expect(ask('mealScan')).rejects.toMatchObject({ code: 'resource-exhausted' });
    await expect(ask('assist')).rejects.toMatchObject({ code: 'resource-exhausted' });
    await expect(ask('coach')).rejects.toMatchObject({ code: 'resource-exhausted' });
  });

  it('gives a recipe import back when the model fails before anything is sent, and counts one that came back with no recipe', async () => {
    fakeDb(PRO);
    global.__create = jest.fn(async () => { throw new Error('OpenAI is down'); });
    await expect(ask('recipe')).rejects.toThrow('OpenAI is down');
    expect(used()).toBe(0);
    fakeModels({ answer: 'no recipe here' });
    expect(await ask('recipe')).toEqual({ completion: 'null' });
    expect(used()).toBe(1);
  });

  it('counts the Health screen\'s own comment apart from the messages a person sends, by the day, and a free person still gets 3', async () => {
    for (let i = 0; i < 3; i += 1) expect(await ask('insight')).toEqual({ completion: 'Here you go.' });
    const error = await failure(ask('insight'));
    expect(error.details).toEqual({ reason: 'ai_limit', bucket: 'insight', limit: 3, tier: 'free' });
    expect(error.message).toBe('Today\'s insight AI messages are used up');
    expect(used('insight')).toBe(3);
    expect(used('coach')).toBe(0);
  });

  it('does not let a pack or the month pay for a comment, or a comment use up the month', async () => {
    fakeDb(PRO);
    packMessages(4);
    setMonth(300);
    for (let i = 0; i < 8; i += 1) await ask('insight');
    await expect(ask('insight')).rejects.toMatchObject({ code: 'resource-exhausted' });
    expect(packLeft()).toBe(4);
    expect(used()).toBe(300);
  });

  it('counts a request that does not say what it is as a Coach message', async () => {
    fakeDb(PRO);
    await ask('whatever');
    await ask(undefined);
    expect(used()).toBe(2);
  });

  it('gives Legend the most', async () => {
    fakeDb(LEGEND);
    setMonth(749);
    expect(await ask()).toEqual({ completion: 'Here you go.' });
    const error = await failure(ask());
    expect(error.details).toMatchObject({ limit: 750, tier: 'legend' });
  });

  it('goes back to Free, with nothing included, when a plan has ended', async () => {
    fakeDb({ ...PRO, expiresAt: '2020-01-01T00:00:00.000Z' });
    const error = await failure(ask());
    expect(error.details).toMatchObject({ limit: 0, tier: 'free' });
  });

  it('starts a new month\'s count at the turn of the month, and keeps the last one', async () => {
    fakeDb(PRO);
    global.__docs.set('aiUsage/u1_2026-09', { uid: 'u1', month: '2026-09', messages: 300 });
    expect(await ask()).toEqual({ completion: 'Here you go.' });
    expect(used()).toBe(1);
    expect(global.__docs.get('aiUsage/u1_2026-09').messages).toBe(300);
  });

  it('counts a request the model turns down as off-topic, since the check still cost something', async () => {
    fakeDb(PRO);
    fakeModels({ allowed: false });
    const out = await ask();
    expect(out.refused).toBe(true);
    expect(used()).toBe(1);
  });

  it('gives the message back when the AI fails before the person gets an answer', async () => {
    fakeDb(PRO);
    setMonth(298);
    global.__create = jest.fn(async () => { throw new Error('OpenAI is down'); });
    await expect(ask()).rejects.toThrow('OpenAI is down');
    expect(used()).toBe(298);
    fakeModels();
    for (let i = 1; i <= 2; i += 1) expect(await ask()).toEqual({ completion: 'Here you go.' });
    await expect(ask()).rejects.toMatchObject({ code: 'resource-exhausted' });
  });

  it('gives a pack message back to the pack when the AI fails before the person gets an answer', async () => {
    packMessages(2);
    global.__create = jest.fn(async () => { throw new Error('OpenAI is down'); });
    await expect(ask()).rejects.toThrow('OpenAI is down');
    expect(packLeft()).toBe(2);
    expect(used()).toBe(0);
  });

  it('gives back only the message of the failed request', async () => {
    fakeDb(PRO);
    await ask('assist');
    await ask('coach');
    global.__create = jest.fn(async () => { throw new Error('boom'); });
    await expect(ask('assist')).rejects.toThrow('boom');
    expect(used()).toBe(2);
  });

  it('still reports the AI failure when giving the message back fails too', async () => {
    fakeDb(PRO);
    global.__create = jest.fn(async () => { throw new Error('OpenAI is down'); });
    const original = global.__db.runTransaction;
    let calls = 0;
    global.__db.runTransaction = (fn) => { calls += 1; return calls === 1 ? original(fn) : Promise.reject(new Error('could not write')); };
    await expect(ask()).rejects.toThrow('OpenAI is down');
  });

  it('does not use up a message on a request that is not valid', async () => {
    fakeDb(PRO);
    packMessages(2);
    await expect(call('postLLM', { messages: [] })).rejects.toMatchObject({ code: 'invalid-argument' });
    await expect(call('postLLM', {})).rejects.toMatchObject({ code: 'invalid-argument' });
    expect(used()).toBe(0);
    expect(packLeft()).toBe(2);
  });

  it('needs a signed-in person, and does not touch the counts without one', async () => {
    await expect(call('postLLM', { messages: [{ role: 'user', content: 'hi' }] }, null)).rejects.toMatchObject({ code: 'unauthenticated' });
    expect(global.__docs.size).toBe(0);
  });

  it('counts each person on their own', async () => {
    fakeDb(PRO);
    setMonth(300);
    await expect(ask()).rejects.toMatchObject({ code: 'resource-exhausted' });
    global.__docs.set('entitlements/u2', PRO);
    expect(await call('postLLM', { messages: [{ role: 'user', content: 'hi' }] }, { uid: 'u2' })).toEqual({ completion: 'Here you go.' });
  });
});

describe('generateWorkoutPlan: a Pro feature', () => {
  const request = { fitnessLevel: 'beginner', goals: ['build muscle'], history: [], profile: {} };

  it('turns a free person away, says it needs Pro, and neither reaches the AI nor saves anything', async () => {
    const error = await failure(call('generateWorkoutPlan', request));
    expect(error.code).toBe('permission-denied');
    expect(error.message).toBe('AI workout plans needs Pro');
    expect(error.details).toEqual({ reason: 'plan_required', feature: 'aiWorkoutPlan', needs: 'pro', tier: 'free' });
    expect(global.__create).not.toHaveBeenCalled();
    expect(global.__saved).toEqual([]);
  });

  it('works for Pro and for Legend', async () => {
    fakeModels({ answer: '{"days":[]}' });
    for (const plan of [PRO, LEGEND]) {
      fakeDb(plan);
      const out = await call('generateWorkoutPlan', request);
      expect(out.plan).toEqual({ days: [] });
    }
  });

  it('turns away a person whose Pro plan has ended', async () => {
    fakeDb({ ...PRO, status: 'expired' });
    await expect(call('generateWorkoutPlan', request)).rejects.toMatchObject({ code: 'permission-denied' });
  });

  it('needs a signed-in person first', async () => {
    await expect(call('generateWorkoutPlan', request, null)).rejects.toMatchObject({ code: 'unauthenticated' });
  });
});

describe('generateBodyCompositionInsight: a Legend feature', () => {
  const request = { goal: 'lose fat', age: 40, scans: [{ date: '2026-01-01', measurements: {} }] };

  it('turns a free person away and says it needs Legend', async () => {
    const error = await failure(call('generateBodyCompositionInsight', request));
    expect(error.code).toBe('permission-denied');
    expect(error.message).toBe('Body scan and 3D body needs Legend');
    expect(error.details).toEqual({ reason: 'plan_required', feature: 'bodyScan', needs: 'legend', tier: 'free' });
    expect(global.__create).not.toHaveBeenCalled();
  });

  it('turns a Pro person away too', async () => {
    fakeDb(PRO);
    const error = await failure(call('generateBodyCompositionInsight', request));
    expect(error.details).toMatchObject({ needs: 'legend', tier: 'pro' });
    expect(global.__create).not.toHaveBeenCalled();
  });

  it('works for Legend', async () => {
    fakeDb(LEGEND);
    fakeModels({ answer: '{"summary":"Going well.","trend":"improving","suggestion":"Keep going."}' });
    const out = await call('generateBodyCompositionInsight', request);
    expect(out).toEqual({ summary: 'Going well.', trend: 'improving', suggestion: 'Keep going.' });
  });
});

describe('extractSpoonacularRecipe: a Pro feature', () => {
  const realFetch = global.fetch;
  beforeEach(() => { global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ title: 'Soup' }) })); });
  afterEach(() => { global.fetch = realFetch; });
  const extract = (data = { url: 'https://example.com/soup' }, auth = AUTH) => call('extractSpoonacularRecipe', data, auth);

  it('turns a free person away, says it needs Pro, and never spends a Spoonacular point', async () => {
    const error = await failure(extract());
    expect(error.code).toBe('permission-denied');
    expect(error.message).toBe('Recipe import needs Pro');
    expect(error.details).toEqual({ reason: 'plan_required', feature: 'recipeImport', needs: 'pro', tier: 'free' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('works for Pro and for Legend', async () => {
    for (const plan of [PRO, LEGEND]) {
      fakeDb(plan);
      expect(await extract()).toEqual({ title: 'Soup' });
    }
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('turns away a person whose Pro plan has ended', async () => {
    fakeDb({ ...PRO, status: 'expired' });
    await expect(extract()).rejects.toMatchObject({ code: 'permission-denied' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('needs a signed-in person first', async () => {
    await expect(extract(undefined, null)).rejects.toMatchObject({ code: 'unauthenticated' });
  });

  it('still asks a Pro person for the link', async () => {
    fakeDb(PRO);
    await expect(extract({})).rejects.toMatchObject({ code: 'invalid-argument' });
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

describe('the AI functions that stay open to every plan', () => {
  it('still answer a free person: nutrition tips and challenges', async () => {
    fakeModels({ answer: '{}' });
    await call('getNutritionRecommendations', { recentWorkouts: [], goals: ['lose weight'], profile: {} });
    await call('generateChallenges', {});
    expect(mainCalls()).toHaveLength(2);
  });

  it('count only the nutrition targets, and take nothing from the Coach\'s messages', async () => {
    fakeModels({ answer: '{}' });
    await call('getNutritionRecommendations', { recentWorkouts: [], goals: [], profile: {} });
    await call('generateChallenges', {});
    expect([...global.__docs.keys()]).toEqual(['aiUsage/u1_' + global.__today]);
    expect(global.__docs.get('aiUsage/u1_' + global.__today)).toEqual({ uid: 'u1', day: global.__today, nutrition: 1 });
  });
});

describe('getNutritionRecommendations: 5 a day', () => {
  const targets = () => call('getNutritionRecommendations', { recentWorkouts: [], goals: ['lose weight'], profile: { weightKg: 80 } });
  const answer = JSON.stringify({ dailyMacros: { calories: 2200, protein: 150, carbs: 250, fat: 70 }, mealIdeas: [], summary: 'ok' });

  beforeEach(() => fakeModels({ answer }));

  it.each([['Free', FREE], ['Pro', PRO], ['Legend', LEGEND]])('gives %s five and counts each', async (_name, plan) => {
    fakeDb(plan);
    for (let i = 1; i <= 5; i += 1) {
      expect((await targets()).recommendations.dailyMacros.calories).toBe(2200);
      expect(used('nutrition')).toBe(i);
    }
    expect(mainCalls()).toHaveLength(5);
  });

  it.each([['Free', FREE], ['Pro', PRO], ['Legend', LEGEND]])('turns %s away on the sixth, says what the limit was, and never reaches the AI', async (_name, plan) => {
    fakeDb(plan);
    for (let i = 0; i < 5; i += 1) await targets();
    const error = await failure(targets());
    expect(error.code).toBe('resource-exhausted');
    expect(error.message).toBe('Today\'s 5 nutrition targets are used up');
    expect(error.details).toEqual({ reason: 'daily_cap', field: 'nutrition', limit: 5 });
    expect(mainCalls()).toHaveLength(5);
    expect(global.__saved).toHaveLength(5);
    expect(used('nutrition')).toBe(5);
  });

  it('is not worded as a Coach or plan limit, so the app does not offer an upgrade for it', async () => {
    const { upgradeFromError } = require('../lib/upgradePrompt');
    for (let i = 0; i < 5; i += 1) await targets();
    expect(upgradeFromError(await failure(targets()))).toBeNull();
  });

  it('counts apart from the Coach: using up the month\'s messages does not use it, and five targets do not use them', async () => {
    fakeDb(PRO);
    setMonth(300);
    await expect(ask()).rejects.toMatchObject({ code: 'resource-exhausted' });
    for (let i = 0; i < 5; i += 1) await targets();
    expect(used('coach')).toBe(300);
    expect(used('nutrition')).toBe(5);
    await expect(targets()).rejects.toMatchObject({ details: { reason: 'daily_cap' } });
  });

  it('starts over the next day, and keeps the day before as it was', async () => {
    global.__docs.set('aiUsage/u1_2000-01-01', { uid: 'u1', day: '2000-01-01', nutrition: 5 });
    expect((await targets()).recommendationId).toBe('rec1');
    expect(used('nutrition')).toBe(1);
    expect(global.__docs.get('aiUsage/u1_2000-01-01').nutrition).toBe(5);
  });

  it('counts each person on their own', async () => {
    for (let i = 0; i < 5; i += 1) await targets();
    await expect(targets()).rejects.toMatchObject({ code: 'resource-exhausted' });
    expect((await call('getNutritionRecommendations', { recentWorkouts: [], goals: [], profile: {} }, { uid: 'u2' })).recommendationId).toBe('rec1');
  });

  it('checks who is asking before it counts anything', async () => {
    const error = await failure(call('getNutritionRecommendations', { recentWorkouts: [], goals: [], profile: {} }, null));
    expect(error.code).toBe('unauthenticated');
    expect(global.__docs.size).toBe(0);
    expect(global.__create).not.toHaveBeenCalled();
  });

  it('gives the request back when the AI fails, so a failure does not use up one of the five', async () => {
    global.__create = jest.fn(async () => { throw new Error('model unavailable'); });
    for (let i = 0; i < 7; i += 1) await expect(targets()).rejects.toThrow('model unavailable');
    expect(used('nutrition')).toBe(0);
    fakeModels({ answer });
    expect((await targets()).recommendationId).toBe('rec1');
    expect(used('nutrition')).toBe(1);
  });

  it('gives the request back when the answer cannot be saved', async () => {
    global.__db.collection = () => ({ add: async () => { throw new Error('write failed'); } });
    await expect(targets()).rejects.toThrow('write failed');
    expect(used('nutrition')).toBe(0);
  });

  it('passes the original failure on even when giving the request back fails too', async () => {
    global.__create = jest.fn(async () => { throw new Error('model unavailable'); });
    const real = global.__db.runTransaction;
    let transactions = 0;
    global.__db.runTransaction = (fn) => { transactions += 1; return transactions === 1 ? real(fn) : Promise.reject(new Error('database down')); };
    await expect(targets()).rejects.toThrow('model unavailable');
    expect(console.error).toHaveBeenCalledWith('[getNutritionRecommendations] could not give the request back', expect.any(Error));
  });

  it('fails, rather than answering for free, when the count cannot be read', async () => {
    global.__db.runTransaction = async () => { throw new Error('database down'); };
    await expect(targets()).rejects.toThrow('database down');
    expect(global.__create).not.toHaveBeenCalled();
  });

  it('lets exactly five through when many requests arrive at once', async () => {
    const results = await Promise.allSettled(Array.from({ length: 9 }, () => targets()));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(5);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(4);
    expect(used('nutrition')).toBe(5);
  });

  it('keeps its secret and region', () => {
    expect(fns.getNutritionRecommendations.__opts.secrets.map((s) => s.name)).toEqual(['OPENAI_API_KEY']);
    expect(fns.getNutritionRecommendations.__opts.region).toBe('us-central1');
  });
});

describe('which model writes the answer', () => {
  const gateCalls = () => global.__create.mock.calls.map((c) => c[0]).filter(isGateCall);
  const targets = () => call('getNutritionRecommendations', { recentWorkouts: [], goals: [], profile: { weightKg: 80 } });
  const ENDED = { tier: 'pro', status: 'active', expiresAt: '2000-01-01T00:00:00.000Z' };

  it.each([['Free', FREE, 'gpt-4o-mini'], ['Pro', PRO, 'gpt-4o'], ['Legend', LEGEND, 'gpt-4o'], ['a plan that has ended', ENDED, 'gpt-4o-mini']])(
    'writes the Coach\'s answer for %s with %s',
    async (_name, plan, model) => {
      fakeDb(plan);
      packMessages(5); // Free and a plan that has ended have none of their own
      await ask();
      expect(mainCalls().map((a) => a.model)).toEqual([model]);
    },
  );

  it('keeps the topic check on the small model for every plan', async () => {
    for (const plan of [FREE, PRO, LEGEND]) {
      fakeModels();
      fakeDb(plan);
      packMessages(5);
      await ask();
      expect(gateCalls().map((a) => a.model)).toEqual(['gpt-4o-mini']);
    }
  });

  it('puts the same scope rule in front of the small model as in front of the large one', async () => {
    const first = [];
    for (const plan of [FREE, PRO]) {
      fakeModels();
      fakeDb(plan);
      packMessages(5);
      await ask();
      first.push(mainCalls()[0].messages[0].content);
    }
    expect(first[0]).toMatch(/^Scope rule from ZOWN HQ/);
    expect(first[0]).toBe(first[1]);
  });

  it('writes the other Coach-style requests the same way: the small model for Free, the large one for Pro', async () => {
    fakeDb(FREE);
    packMessages(5);
    await ask('assist');
    await ask('brief');
    expect(mainCalls().map((a) => a.model)).toEqual(['gpt-4o-mini', 'gpt-4o-mini']);
    fakeModels();
    fakeDb(PRO);
    await ask('assist');
    await ask('brief');
    expect(mainCalls().map((a) => a.model)).toEqual(['gpt-4o', 'gpt-4o']);
  });

  it('uses the large model for recipe import, which only Pro and Legend can reach', async () => {
    for (const plan of [PRO, LEGEND]) {
      fakeModels({ answer: JSON.stringify({ title: 'Oats', ingredients: ['oats'], steps: ['Cook'] }) });
      fakeDb(plan);
      await ask('recipe');
      expect(mainCalls().map((a) => a.model)).toEqual(['gpt-4o']);
    }
  });

  it('writes nutrition targets with the small model for Free and the large one for Pro and Legend', async () => {
    const answer = JSON.stringify({ dailyMacros: { calories: 2200, protein: 150, carbs: 250, fat: 70 }, mealIdeas: [], summary: 'ok' });
    for (const [plan, model] of [[FREE, 'gpt-4o-mini'], [PRO, 'gpt-4o'], [LEGEND, 'gpt-4o'], [ENDED, 'gpt-4o-mini']]) {
      fakeModels({ answer });
      fakeDb(plan);
      await targets();
      expect(mainCalls().map((a) => a.model)).toEqual([model]);
    }
  });

  it('still gives a Free person their nutrition targets, saved as before', async () => {
    fakeModels({ answer: JSON.stringify({ dailyMacros: { calories: 2100, protein: 140, carbs: 240, fat: 65 }, mealIdeas: [], summary: 'ok' }) });
    const out = await targets();
    expect(out.recommendationId).toBe('rec1');
    expect(out.recommendations.dailyMacros.calories).toBe(2100);
    expect(global.__saved).toHaveLength(1);
  });

  it('gives a nutrition request back when the plan cannot be read, rather than losing one of the five', async () => {
    fakeModels();
    const realDoc = global.__db.doc;
    global.__db.doc = (path) => (path.startsWith('entitlements/') ? { get: async () => { throw new Error('database down'); } } : realDoc(path));
    await expect(targets()).rejects.toThrow('database down');
    expect(used('nutrition')).toBe(0);
    expect(global.__create).not.toHaveBeenCalled();
  });

  it('leaves the Pro workout plan on the large model', async () => {
    fakeModels({ answer: '{"days":[]}' });
    fakeDb(PRO);
    await call('generateWorkoutPlan', { fitnessLevel: 'beginner', goals: ['strength'], history: [] });
    expect(mainCalls().map((a) => a.model)).toEqual(['gpt-4o']);
  });

  it('leaves the challenges, which are made once for everybody, on the large model', async () => {
    fakeModels({ answer: '{}' });
    await call('generateChallenges', {});
    expect(mainCalls().map((a) => a.model)).toEqual(['gpt-4o']);
  });
});

describe('the functions that were removed', () => {
  it('are no longer there to be called', () => {
    expect(fns.getProgressSummary).toBeUndefined();
    expect(fns.sendWorkoutReminder).toBeUndefined();
  });

  it('leave the others in place', () => {
    for (const name of ['generateWorkoutPlan', 'generateBodyCompositionInsight', 'getNutritionRecommendations', 'postLLM', 'generateChallenges', 'refreshSpotifyToken', 'instagramEmbed']) {
      expect(typeof fns[name]).toBe('function');
    }
  });
});
