// services/coachService.js: a reply that came with buttons is saved with the actions the Coach wrote, and read back with them, so the model is shown it the
// way it wrote it after the Coach is closed and opened again. A reply without them is saved and read as it always was.
jest.mock('firebase/firestore', () => ({
  collection: (...a) => global.__fs.collection(...a),
  addDoc: (...a) => global.__fs.addDoc(...a),
  query: (...a) => global.__fs.query(...a),
  where: (...a) => global.__fs.where(...a),
  getDocs: (...a) => global.__fs.getDocs(...a),
  serverTimestamp: () => 'SERVER_TIME',
}), { virtual: true });
jest.mock('../src/config/firebase', () => ({ db: { fake: true } }));

import { getCoachHistory, saveCoachMessage } from '../services/coachService';

const BLOCK = '[{"type":"log_water","glasses":3}]';

const makeFs = (docs = []) => ({
  collection: jest.fn((db, name) => ({ name })),
  addDoc: jest.fn(async () => ({ id: 'new' })),
  query: jest.fn((c) => c),
  where: jest.fn(() => ({})),
  getDocs: jest.fn(async () => ({
    docs: docs.map(([id, data]) => ({ id, data: () => data })),
  })),
});
const at = (n) => ({ toDate: () => new Date(2026, 11, 14, 9, n) });

beforeEach(() => { global.__fs = makeFs(); });

describe('saveCoachMessage', () => {
  it('saves the actions with a reply that came with buttons', async () => {
    await saveCoachMessage('u1', 'assistant', 'I will log 3 glasses. Want me to do that?', { block: BLOCK });
    expect(global.__fs.addDoc).toHaveBeenCalledTimes(1);
    expect(global.__fs.addDoc.mock.calls[0][1]).toEqual({
      userId: 'u1', role: 'assistant', content: 'I will log 3 glasses. Want me to do that?', block: BLOCK, createdAt: 'SERVER_TIME',
    });
  });

  it('saves a reply with no actions exactly as before: no block field at all', async () => {
    await saveCoachMessage('u1', 'assistant', 'Eat more protein.');
    await saveCoachMessage('u1', 'assistant', 'Eat more protein.', undefined);
    await saveCoachMessage('u1', 'user', 'hi', { block: '' });
    await saveCoachMessage('u1', 'user', 'hi', { block: 7 });
    await saveCoachMessage('u1', 'user', 'hi', {});
    global.__fs.addDoc.mock.calls.forEach(([, data]) => {
      expect(Object.keys(data).sort()).toEqual(['content', 'createdAt', 'role', 'userId']);
    });
  });

  it('saves nothing for no one', async () => {
    await saveCoachMessage('', 'assistant', 'x', { block: BLOCK });
    await saveCoachMessage(undefined, 'assistant', 'x');
    expect(global.__fs.addDoc).not.toHaveBeenCalled();
  });
});

describe('getCoachHistory', () => {
  it('gives back the actions a reply was saved with, and nothing extra for the rest', async () => {
    global.__fs = makeFs([
      ['m2', { userId: 'u1', role: 'assistant', content: 'I will log 3 glasses. Want me to do that?', block: BLOCK, createdAt: at(2) }],
      ['m1', { userId: 'u1', role: 'user', content: 'I drank 3 glasses', createdAt: at(1) }],
      ['m3', { userId: 'u1', role: 'assistant', content: 'Old reply', block: '', createdAt: at(3) }],
      ['m4', { userId: 'u1', role: 'assistant', content: 'Odd reply', block: { not: 'text' }, createdAt: at(4) }],
    ]);
    const history = await getCoachHistory('u1');
    expect(history.map((m) => m.id)).toEqual(['m1', 'm2', 'm3', 'm4']);
    expect(history[1].block).toBe(BLOCK);
    [0, 2, 3].forEach((i) => expect('block' in history[i]).toBe(false));
    expect(history[0]).toEqual({ id: 'm1', role: 'user', content: 'I drank 3 glasses', createdAt: new Date(2026, 11, 14, 9, 1) });
  });

  it('gives nothing for no one', async () => {
    expect(await getCoachHistory('')).toEqual([]);
  });
});
