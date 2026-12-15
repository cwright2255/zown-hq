// The message packs a person can add on the plans screen (lib/messagePacks.js).
import {
  MEMBER_MESSAGE_PACKS, MESSAGE_PACKS, MESSAGE_PACKS_INTRO, MESSAGE_PACKS_INTRO_FREE, MESSAGE_PACKS_INTRO_MEMBER, MESSAGE_PACKS_TITLE,
  packById, packTitle, packsFor, packsIntroFor,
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
    MEMBER_MESSAGE_PACKS.forEach((p) => expect(Object.keys(p).sort()).toEqual(['id', 'member', 'messages']));
    const words = [MESSAGE_PACKS_TITLE, MESSAGE_PACKS_INTRO, MESSAGE_PACKS_INTRO_FREE, MESSAGE_PACKS_INTRO_MEMBER, ...MESSAGE_PACKS.map(packTitle)].join(' ');
    expect(words).not.toMatch(/[$€£]|\d\.\d\d|USD/);
  });

  it('cannot be changed by the code that reads them', () => {
    expect(Object.isFrozen(MESSAGE_PACKS)).toBe(true);
    MESSAGE_PACKS.forEach((p) => expect(Object.isFrozen(p)).toBe(true));
    expect(Object.isFrozen(MEMBER_MESSAGE_PACKS)).toBe(true);
    MEMBER_MESSAGE_PACKS.forEach((p) => expect(Object.isFrozen(p)).toBe(true));
  });
});

describe('the member packs Legend pays less for', () => {
  it('are the same sizes as the standard ones, each its own product in the store, with _member on its id', () => {
    expect(MEMBER_MESSAGE_PACKS.map((p) => p.messages)).toEqual(MESSAGE_PACKS.map((p) => p.messages));
    expect(MEMBER_MESSAGE_PACKS.map((p) => p.id)).toEqual(['messages_25_member', 'messages_100_member', 'messages_250_member']);
    const all = [...MESSAGE_PACKS, ...MEMBER_MESSAGE_PACKS].map((p) => p.id);
    expect(new Set(all).size).toBe(all.length);
  });

  it('are what Legend is shown, and the standard packs are what Free and Pro are shown', () => {
    expect(packsFor('legend')).toBe(MEMBER_MESSAGE_PACKS);
    expect(packsFor('pro')).toBe(MESSAGE_PACKS);
    expect(packsFor('free')).toBe(MESSAGE_PACKS);
    expect(packsFor(undefined)).toBe(MESSAGE_PACKS);
    expect(packsFor('platinum')).toBe(MESSAGE_PACKS);
  });
});

describe('finding and naming a pack', () => {
  it('finds a pack by its id, and nothing for any other', () => {
    expect(packById('messages_100')).toEqual({ id: 'messages_100', messages: 100 });
    expect(packById('messages_100_member')).toEqual({ id: 'messages_100_member', messages: 100, member: true });
    ['', 'messages_7', undefined, null, 100, 'MESSAGES_100', 'messages_100_member_member'].forEach((id) => expect(packById(id)).toBeNull());
  });

  it('names a pack by its size', () => {
    expect(packTitle({ id: 'messages_25', messages: 25 })).toBe('25 messages');
  });
});

describe('what the screen says about them', () => {
  it('says what the server does with them: used only after the month\'s own run out, no expiry, every plan', () => {
    expect(MESSAGE_PACKS_INTRO).toMatch(/only after your plan's messages for the month run out/);
    expect(MESSAGE_PACKS_INTRO).toMatch(/never expire/);
    expect(MESSAGE_PACKS_INTRO).toMatch(/every plan/);
  });

  it('tells a free person that Free includes no messages, and that Pro gives a monthly allowance', () => {
    expect(packsIntroFor('free')).toBe(MESSAGE_PACKS_INTRO_FREE);
    expect(MESSAGE_PACKS_INTRO_FREE).toMatch(/Free does not include AI messages/);
    expect(MESSAGE_PACKS_INTRO_FREE).toMatch(/never expire/);
    expect(MESSAGE_PACKS_INTRO_FREE).toMatch(/Pro gives you a monthly allowance/);
  });

  it('tells Legend the packs are at their member price, and still that they come after the month and never expire', () => {
    expect(packsIntroFor('legend')).toBe(MESSAGE_PACKS_INTRO_MEMBER);
    expect(MESSAGE_PACKS_INTRO_MEMBER).toMatch(/member price/);
    expect(MESSAGE_PACKS_INTRO_MEMBER).toMatch(/only after your plan's messages for the month run out/);
    expect(MESSAGE_PACKS_INTRO_MEMBER).toMatch(/never expire/);
  });

  it('says the standard thing to Pro, and to a person whose plan is not known', () => {
    expect(packsIntroFor('pro')).toBe(MESSAGE_PACKS_INTRO);
    expect(packsIntroFor(undefined)).toBe(MESSAGE_PACKS_INTRO_FREE);
  });
});
