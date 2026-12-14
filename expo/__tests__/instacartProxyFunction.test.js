// The cloud function that holds Instacart's key so the app does not (createInstacartLink in functions/src/index.js) and what it builds
// and checks (functions/src/instacartList.js). index.js is loaded with the Firebase packages replaced by small fakes, and fetch replaced,
// so nothing leaves the test.

jest.mock('firebase-admin/app', () => ({ initializeApp: jest.fn() }), { virtual: true });
jest.mock('firebase-admin/firestore', () => ({ getFirestore: () => ({}), FieldValue: {} }), { virtual: true });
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
jest.mock('firebase-functions/params', () => ({ defineSecret: (name) => ({ name, value: () => (global.__secrets && global.__secrets[name]) ?? 'secret-' + name }) }), { virtual: true });
jest.mock('openai', () => ({ __esModule: true, default: class OpenAI {} }), { virtual: true });
jest.mock('../functions/src/accountErasure.js', () => ({ eraseUserAccount: jest.fn() }));

import {
  INSTACART_TITLE, LINK_DAYS, MOST_ITEMS, MOST_NAME, MOST_QUANTITY, lineName, lineQuantity, lineUnit, lineItem, instacartBody, instacartLink,
} from '../functions/src/instacartList.js';

const AUTH = { uid: 'u1' };
const PAGE = 'https://www.instacart.com/store/shopping_lists/1234';

describe('lineName', () => {
  it('gives the name with runs of spaces made single', () => {
    expect(lineName('flour')).toBe('flour');
    expect(lineName('  boneless   skinless\tchicken  ')).toBe('boneless skinless chicken');
    expect(lineName('olive\noil')).toBe('olive oil');
  });

  it('drops control characters', () => {
    expect(lineName('to\u0000fu')).toBe('to fu');
    expect(lineName('\u0007')).toBeNull();
  });

  it('cuts a long name to the limit', () => {
    expect(lineName('a'.repeat(MOST_NAME + 40))).toBe('a'.repeat(MOST_NAME));
  });

  it.each([[undefined], [null], [''], ['   '], [5], [true], [{}], [['tofu']]])('is null for %j', (value) => {
    expect(lineName(value)).toBeNull();
  });
});

describe('lineQuantity', () => {
  it('takes a number above 0, or text that holds one, to two places', () => {
    expect(lineQuantity(2)).toBe(2);
    expect(lineQuantity('1.5')).toBe(1.5);
    expect(lineQuantity(0.3333)).toBe(0.33);
    expect(lineQuantity(MOST_QUANTITY)).toBe(MOST_QUANTITY);
  });

  it.each([[0], [-1], [0.001], [MOST_QUANTITY + 1], [NaN], [Infinity], [''], ['  '], ['lots'], [null], [undefined], [true], [[2]], [{}]])('is null for %j', (value) => {
    expect(lineQuantity(value)).toBeNull();
  });
});

describe('lineUnit', () => {
  it('spells out the units the app uses', () => {
    expect(lineUnit('cup')).toBe('cup');
    expect(lineUnit('tbsp')).toBe('tablespoon');
    expect(lineUnit('tsp')).toBe('teaspoon');
    expect(lineUnit('oz')).toBe('ounce');
    expect(lineUnit('lb')).toBe('pound');
    expect(lineUnit('g')).toBe('gram');
    expect(lineUnit('kg')).toBe('kilogram');
    expect(lineUnit('ml')).toBe('milliliter');
    expect(lineUnit('l')).toBe('liter');
    expect(lineUnit('can')).toBe('can');
    expect(lineUnit(' TBSP ')).toBe('tablespoon');
  });

  it('is null for a unit it does not know, whatever it is called', () => {
    ['clove', 'slice', 'pinch', 'bunch', '', '  ', 'constructor', '__proto__', 'toString', 5, null, undefined, {}].forEach((u) => {
      expect(lineUnit(u)).toBeNull();
    });
  });
});

describe('lineItem', () => {
  it('has a name and an amount in a unit Instacart spells out', () => {
    expect(lineItem({ name: 'flour', quantity: 2, unit: 'cup' })).toEqual({ name: 'flour', line_item_measurements: [{ quantity: 2, unit: 'cup' }] });
    expect(lineItem({ name: 'butter', quantity: 4, unit: 'tbsp' })).toEqual({ name: 'butter', line_item_measurements: [{ quantity: 4, unit: 'tablespoon' }] });
  });

  it('has an amount with no unit for things counted, which Instacart takes as each', () => {
    expect(lineItem({ name: 'eggs', quantity: 3, unit: '' })).toEqual({ name: 'eggs', line_item_measurements: [{ quantity: 3 }] });
    expect(lineItem({ name: 'eggs', quantity: 3 })).toEqual({ name: 'eggs', line_item_measurements: [{ quantity: 3 }] });
  });

  it('has just the name when there is no amount', () => {
    expect(lineItem({ name: 'salt' })).toEqual({ name: 'salt' });
    expect(lineItem({ name: 'salt', quantity: null, unit: 'tsp' })).toEqual({ name: 'salt' });
    expect(lineItem({ name: 'salt', quantity: 0, unit: 'tsp' })).toEqual({ name: 'salt' });
  });

  it('has just the name when the unit is not one Instacart is known to take, so 3 cloves is never 3 heads', () => {
    expect(lineItem({ name: 'garlic', quantity: 3, unit: 'clove' })).toEqual({ name: 'garlic' });
    expect(lineItem({ name: 'bread', quantity: 2, unit: 'slice' })).toEqual({ name: 'bread' });
  });

  it('is null without a name, or for something that is not a line', () => {
    [null, undefined, 5, 'flour', [], {}, { name: '' }, { name: '  ' }, { name: 3, quantity: 2 }].forEach((raw) => {
      expect(lineItem(raw)).toBeNull();
    });
  });

  it('sends nothing but a name and an amount, whatever else comes with the line', () => {
    const out = lineItem({ name: 'flour', quantity: 2, unit: 'cup', title: 'x', link_type: 'recipe', product_ids: [1], upcs: ['1'], filters: { a: 1 }, id: 'g1', recipes: ['Pancakes'] });
    expect(Object.keys(out).sort()).toEqual(['line_item_measurements', 'name']);
  });
});

describe('instacartBody', () => {
  it('is a shopping list page with the title, link life and lines fixed here', () => {
    const body = instacartBody([{ name: 'flour', quantity: 2, unit: 'cup' }, { name: 'salt' }]);
    expect(body).toEqual({
      request: {
        title: INSTACART_TITLE,
        link_type: 'shopping_list',
        expires_in: LINK_DAYS,
        line_items: [{ name: 'flour', line_item_measurements: [{ quantity: 2, unit: 'cup' }] }, { name: 'salt' }],
      },
      count: 2,
      trimmed: false,
    });
    expect(LINK_DAYS).toBeLessThanOrEqual(365);
  });

  it('leaves out lines with no name and says how many are in the page', () => {
    const body = instacartBody([{ name: 'flour' }, null, { name: '' }, 7, { name: 'milk' }]);
    expect(body.request.line_items.map((l) => l.name)).toEqual(['flour', 'milk']);
    expect(body.count).toBe(2);
  });

  it('sends the first lines up to the limit, and says some were left off', () => {
    const items = Array.from({ length: MOST_ITEMS + 25 }, (_, i) => ({ name: `item ${i}` }));
    const body = instacartBody(items);
    expect(body.request.line_items).toHaveLength(MOST_ITEMS);
    expect(body.request.line_items[MOST_ITEMS - 1].name).toBe(`item ${MOST_ITEMS - 1}`);
    expect(body.count).toBe(MOST_ITEMS);
    expect(body.trimmed).toBe(true);
  });

  it('does not say lines were left off when exactly the limit is sent', () => {
    const body = instacartBody(Array.from({ length: MOST_ITEMS }, (_, i) => ({ name: `item ${i}` })));
    expect(body.trimmed).toBe(false);
  });

  it('is null with nothing to send', () => {
    [undefined, null, 'flour', {}, [], [null], [{}], [{ name: ' ' }]].forEach((items) => expect(instacartBody(items)).toBeNull());
  });

  it('cannot be made to ask for something else: the page, title and link life are not the app\'s to change', () => {
    const body = instacartBody({ length: 1, 0: { name: 'x' } });
    expect(body).toBeNull();
    const out = instacartBody([{ name: 'x' }]);
    expect(Object.keys(out.request).sort()).toEqual(['expires_in', 'line_items', 'link_type', 'title']);
  });
});

describe('instacartLink', () => {
  it('takes an https address on Instacart\'s own sites', () => {
    expect(instacartLink({ products_link_url: PAGE })).toBe(PAGE);
    expect(instacartLink({ products_link_url: 'https://customers.dev.instacart.tools/store/shopping_lists/9' })).toBe('https://customers.dev.instacart.tools/store/shopping_lists/9');
    expect(instacartLink({ products_link_url: 'https://instacart.com/x?utm_source=a&b=c' })).toBe('https://instacart.com/x?utm_source=a&b=c');
  });

  it.each([
    ['http, not https', 'http://www.instacart.com/x'],
    ['another site', 'https://evil.example/instacart.com'],
    ['a site that only ends the same way', 'https://notinstacart.com/x'],
    ['a name with Instacart as a prefix', 'https://instacart.com.evil.example/x'],
    ['an app link', 'instacart://shopping_lists/1'],
    ['a script', 'javascript:alert(1)'],
    ['a name and password', 'https://user:pass@www.instacart.com/x'],
    ['text that is not an address', 'not a url'],
    ['nothing', ''],
    ['an address that is too long', `https://www.instacart.com/${'a'.repeat(2100)}`],
  ])('refuses %s', (_name, url) => {
    expect(instacartLink({ products_link_url: url })).toBeNull();
  });

  it('refuses an answer that is not what it expects', () => {
    [undefined, null, 'x', 5, [], {}, { products_link_url: 5 }, { products_link_url: null }, { url: PAGE }].forEach((a) => expect(instacartLink(a)).toBeNull());
  });
});

describe('createInstacartLink', () => {
  let fns;
  const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
  const call = (data, auth = AUTH) => fns.createInstacartLink({ auth, data });
  const items = [{ name: 'flour', quantity: 2, unit: 'cup' }, { name: 'eggs', quantity: 3, unit: '' }, { name: 'salt' }];

  beforeEach(() => {
    jest.resetModules();
    delete process.env.INSTACART_BASE_URL;
    fns = require('../functions/src/index.js');
    global.fetch = jest.fn(async () => json({ products_link_url: PAGE }));
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => { jest.restoreAllMocks(); delete global.fetch; delete process.env.INSTACART_BASE_URL; delete global.__secrets; });

  it('needs a signed-in caller', async () => {
    await expect(call({ items }, null)).rejects.toMatchObject({ code: 'unauthenticated' });
    await expect(call({ items }, {})).rejects.toMatchObject({ code: 'unauthenticated' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('keeps the key in this function, with one region and a cap on how many copies run', () => {
    const opts = fns.createInstacartLink.__opts;
    expect(opts.secrets.map((s) => s.name)).toEqual(['INSTACART_API_KEY']);
    expect(opts.region).toBe('us-central1');
    expect(opts.maxInstances).toBe(10);
    expect(opts.timeoutSeconds).toBe(20);
  });

  it('asks Instacart for a shopping list page with the key from the server, and gives back the address', async () => {
    const answer = await call({ items });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe('https://connect.instacart.com/idp/v1/products/products_link');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ Authorization: 'Bearer secret-INSTACART_API_KEY', Accept: 'application/json', 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual({
      title: INSTACART_TITLE,
      link_type: 'shopping_list',
      expires_in: LINK_DAYS,
      line_items: [
        { name: 'flour', line_item_measurements: [{ quantity: 2, unit: 'cup' }] },
        { name: 'eggs', line_item_measurements: [{ quantity: 3 }] },
        { name: 'salt' },
      ],
    });
    expect(answer).toEqual({ url: PAGE, count: 3, trimmed: false });
  });

  it('uses the development host only when told to, and only that one', async () => {
    process.env.INSTACART_BASE_URL = 'https://connect.dev.instacart.tools';
    await call({ items });
    expect(global.fetch.mock.calls[0][0]).toBe('https://connect.dev.instacart.tools/idp/v1/products/products_link');
    process.env.INSTACART_BASE_URL = 'https://evil.example';
    await call({ items });
    expect(global.fetch.mock.calls[1][0]).toBe('https://connect.instacart.com/idp/v1/products/products_link');
  });

  it('says some lines were left off when there are more than a page takes', async () => {
    const many = Array.from({ length: MOST_ITEMS + 5 }, (_, i) => ({ name: `item ${i}` }));
    const answer = await call({ items: many });
    expect(JSON.parse(global.fetch.mock.calls[0][1].body).line_items).toHaveLength(MOST_ITEMS);
    expect(answer).toMatchObject({ count: MOST_ITEMS, trimmed: true });
  });

  it.each([[undefined], [{}], [{ items: 'flour' }], [{ items: [] }], [{ items: [{}] }], [{ items: [{ name: '' }] }]])('refuses %j without calling Instacart', async (data) => {
    await expect(call(data)).rejects.toMatchObject({ code: 'invalid-argument' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('says it is not set up, and does not call Instacart, when the key is empty', async () => {
    global.__secrets = { INSTACART_API_KEY: '' };
    await expect(call({ items })).rejects.toMatchObject({ code: 'failed-precondition' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('says so, without the key or the list, when Instacart refuses', async () => {
    global.fetch.mockResolvedValue(json({ errors: [{ message: 'bad key' }] }, 401));
    const error = await call({ items }).catch((e) => e);
    expect(error).toMatchObject({ code: 'internal' });
    expect(error.message).toBe('Instacart request failed: 401');
    expect(console.warn).toHaveBeenCalledWith('[createInstacartLink] request failed', { status: 401 });
    for (const args of [...console.warn.mock.calls, ...console.error.mock.calls]) {
      expect(JSON.stringify(args)).not.toContain('secret-');
      expect(JSON.stringify(args)).not.toContain('flour');
    }
  });

  it('says Instacart could not be reached when the request fails outright', async () => {
    global.fetch.mockRejectedValue(new Error('ECONNRESET secret-INSTACART_API_KEY'));
    const error = await call({ items }).catch((e) => e);
    expect(error).toMatchObject({ code: 'unavailable', message: 'Instacart could not be reached' });
    expect(JSON.stringify(console.warn.mock.calls)).not.toContain('secret-');
  });

  it('does not pass on an address that is not Instacart\'s, or an answer with none', async () => {
    for (const answer of [{ products_link_url: 'https://evil.example/x' }, { products_link_url: 'javascript:1' }, {}, null]) {
      global.fetch.mockResolvedValueOnce(answer === null
        ? { ok: true, status: 200, json: async () => { throw new Error('not json'); } }
        : json(answer));
      await expect(call({ items })).rejects.toMatchObject({ code: 'internal', message: 'Instacart sent no link' });
    }
  });

  it('holds no other key and sends the person nothing about themselves', async () => {
    await call({ items: [{ name: 'flour', quantity: 1, unit: 'cup', uid: 'u1', email: 'a@b.c' }] });
    const body = global.fetch.mock.calls[0][1].body;
    expect(body).not.toContain('u1');
    expect(body).not.toContain('a@b.c');
  });
});
