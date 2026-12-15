// The message packs a person can add on the plans screen (lib/messagePacks.js).
import {
  MESSAGE_PACKS, MESSAGE_PACKS_INTRO, MESSAGE_PACKS_TITLE, packById, packTitle,
} from '../lib/messagePacks';

describe('the packs on offer', () => {
  it('are three, smallest first, each a whole number of messages', () => {
    expect(MESSAGE_PACKS.map((p) => p.messages)).toEqual([25, 100, 250]);
    MESSAGE_PACKS.forEach((p) => expect(Number.isInteger(p.messages) && p.messages > 0).toBe(true));
    const sizes = MESSAGE_PACKS.map((p) => p.messages);
    expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
  });

  it('each has its own product id for the store, named for its size', () => {
    const ids = MESSAGE_PACKS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    MESSAGE_PACKS.forEach((p) => expect(p.id).toBe(`messages_${p.messages}`));
  });

  it('carry no price: the store gives it in the person\'s own currency', () => {
    MESSAGE_PACKS.forEach((p) => expect(Object.keys(p).sort()).toEqual(['id', 'messages']));
    expect(`${MESSAGE_PACKS_TITLE} ${MESSAGE_PACKS_INTRO} ${MESSAGE_PACKS.map(packTitle).join(' ')}`).not.toMatch(/[$€£]|\d\.\d\d|USD/);
  });

  it('cannot be changed by the code that reads them', () => {
    expect(Object.isFrozen(MESSAGE_PACKS)).toBe(true);
    MESSAGE_PACKS.forEach((p) => expect(Object.isFrozen(p)).toBe(true));
  });
});

describe('finding and naming a pack', () => {
  it('finds a pack by its id, and nothing for any other', () => {
    expect(packById('messages_100')).toEqual({ id: 'messages_100', messages: 100 });
    ['', 'messages_7', undefined, null, 100, 'MESSAGES_100'].forEach((id) => expect(packById(id)).toBeNull());
  });

  it('names a pack by its size', () => {
    expect(packTitle({ id: 'messages_25', messages: 25 })).toBe('25 messages');
  });
});

describe('what the screen says about them', () => {
  it('says what the server does with them: used only when the day\'s run out, no expiry, every plan', () => {
    expect(MESSAGE_PACKS_INTRO).toMatch(/only when your day's own run out/);
    expect(MESSAGE_PACKS_INTRO).toMatch(/never expire/);
    expect(MESSAGE_PACKS_INTRO).toMatch(/every plan/);
  });
});
