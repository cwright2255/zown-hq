// What the "Order with Instacart" button sends and says (lib/instacartOrder.js) and how the app asks for the page (services/instacartService.js).
import { MOST_LINES, orderItems, orderLabel, isInstacartUrl, orderErrorText, trimmedNote } from '../lib/instacartOrder';
import * as callProxyModule from '../services/callProxy';
import { createOrderLink } from '../services/instacartService';
import { MOST_ITEMS } from '../functions/src/instacartList.js';

const line = (extra) => ({ id: 'g1', ingredient: 'flour', amount: 2, unit: 'cup', recipes: ['Pancakes'], recipeIds: ['r1'], checked: false, category: 'Grains & Bread', ...extra });

describe('orderItems', () => {
  it('has the name, amount and unit of each line still to buy, and nothing else', () => {
    const out = orderItems([line(), line({ id: 'g2', ingredient: 'milk', amount: 1.5, unit: 'cup' })]);
    expect(out).toEqual([{ name: 'flour', quantity: 2, unit: 'cup' }, { name: 'milk', quantity: 1.5, unit: 'cup' }]);
    out.forEach((o) => expect(Object.keys(o).sort()).toEqual(['name', 'quantity', 'unit']));
  });

  it('leaves out lines that are ticked off', () => {
    expect(orderItems([line({ checked: true }), line({ id: 'g2', ingredient: 'milk' })]).map((o) => o.name)).toEqual(['milk']);
  });

  it('leaves out lines with no name, and takes the spaces off the ones with', () => {
    expect(orderItems([line({ ingredient: '' }), line({ ingredient: '   ' }), line({ ingredient: null }), null, undefined, 5, line({ ingredient: '  eggs ' })]).map((o) => o.name)).toEqual(['eggs']);
  });

  it('has no amount, and no unit, for a line without one that makes sense', () => {
    [null, undefined, 0, -2, NaN, Infinity, '2', {}].forEach((amount) => {
      expect(orderItems([line({ ingredient: 'salt', amount, unit: 'tsp' })])).toEqual([{ name: 'salt', quantity: null, unit: '' }]);
    });
  });

  it('has an amount with no unit for things counted', () => {
    expect(orderItems([line({ ingredient: 'eggs', amount: 3, unit: '' })])).toEqual([{ name: 'eggs', quantity: 3, unit: '' }]);
    expect(orderItems([line({ ingredient: 'eggs', amount: 3, unit: undefined })])).toEqual([{ name: 'eggs', quantity: 3, unit: '' }]);
  });

  it('is empty for no list', () => {
    [undefined, null, 'x', 5, {}, []].forEach((list) => expect(orderItems(list)).toEqual([]));
  });

  it('keeps the order of the list', () => {
    expect(orderItems(['a', 'b', 'c'].map((n, i) => line({ id: `g${i}`, ingredient: n }))).map((o) => o.name)).toEqual(['a', 'b', 'c']);
  });

  it('sends nothing about the recipes or the person', () => {
    expect(JSON.stringify(orderItems([line({ recipes: ['Grandma\'s secret pancakes'], recipeIds: ['r-private'] })]))).not.toMatch(/Grandma|r-private|Pancakes/);
  });
});

describe('orderLabel', () => {
  it('counts the lines still to buy', () => {
    expect(orderLabel([line()])).toBe('1 item');
    expect(orderLabel([line(), line({ id: 'g2' })])).toBe('2 items');
    expect(orderLabel([line(), line({ id: 'g2', checked: true })])).toBe('1 item');
    expect(orderLabel([])).toBe('0 items');
  });
});

describe('isInstacartUrl', () => {
  it.each([
    ['https://www.instacart.com/store/shopping_lists/1'],
    ['https://instacart.com/x'],
    ['https://customers.dev.instacart.tools/store/shopping_lists/1'],
    ['https://INSTACART.COM/x'],
  ])('takes %s', (url) => expect(isInstacartUrl(url)).toBe(true));

  it.each([
    ['http://www.instacart.com/x'],
    ['https://evil.example/instacart.com'],
    ['https://notinstacart.com/x'],
    ['https://instacart.com.evil.example/x'],
    ['https://user:pass@www.instacart.com/x'],
    ['instacart://x'],
    ['javascript:alert(1)'],
    ['tel:+15555550100'],
    ['not a url'],
    [''],
    [`https://www.instacart.com/${'a'.repeat(2100)}`],
    [null], [undefined], [5], [{}], [['https://www.instacart.com/x']],
  ])('refuses %j', (url) => expect(isInstacartUrl(url)).toBe(false));
});

describe('orderErrorText', () => {
  it('says what to do for each way it can fail', () => {
    expect(orderErrorText({ code: 'functions/unauthenticated' })).toBe('Sign in to order with Instacart.');
    expect(orderErrorText({ code: 'unauthenticated' })).toBe('Sign in to order with Instacart.');
    expect(orderErrorText({ code: 'functions/failed-precondition' })).toBe('Ordering with Instacart is not set up yet.');
    expect(orderErrorText({ code: 'functions/unavailable' })).toMatch(/could not be reached/);
    expect(orderErrorText({ code: 'functions/deadline-exceeded' })).toMatch(/could not be reached/);
  });

  it('has plain words for anything else, and never shows the error\'s own text', () => {
    const text = orderErrorText({ code: 'functions/internal', message: 'Instacart request failed: 401 Bearer secret' });
    expect(text).toBe('Something went wrong opening Instacart. Please try again in a moment.');
    expect(text).not.toMatch(/401|Bearer|secret/);
    [null, undefined, 'x', {}, new Error('boom')].forEach((e) => expect(orderErrorText(e)).toBe(text));
  });
});

describe('trimmedNote', () => {
  it('says how many are on the page, and what to do for the rest', () => {
    expect(trimmedNote(100)).toBe('Instacart takes up to 100 items at a time, so the first 100 are on the page. Order again once those are ticked off to get the rest.');
  });
});

describe('the limit', () => {
  it('is the same one the function uses', () => {
    expect(MOST_LINES).toBe(MOST_ITEMS);
  });
});

describe('createOrderLink', () => {
  // callProxy is replaced on the module itself rather than with jest.mock: another test file that loads the real service first would
  // leave this file's mock unused, depending on the order the files run in.
  let callProxy;
  beforeEach(() => { callProxy = jest.spyOn(callProxyModule, 'callProxy'); });
  afterEach(() => { callProxy.mockRestore(); });

  const items = [{ name: 'flour', quantity: 2, unit: 'cup' }, { name: 'salt', quantity: null, unit: '' }];
  const PAGE = 'https://www.instacart.com/store/shopping_lists/1234';

  it('asks the function by name with the lines, and gives back the address and how many went', async () => {
    callProxy.mockResolvedValue({ url: PAGE, count: 2, trimmed: false });
    await expect(createOrderLink(items)).resolves.toEqual({ url: PAGE, count: 2, trimmed: false });
    expect(callProxy).toHaveBeenCalledWith('createInstacartLink', { items });
  });

  it('says some were left off only when the function says so', async () => {
    callProxy.mockResolvedValue({ url: PAGE, count: 100, trimmed: true });
    await expect(createOrderLink(items)).resolves.toMatchObject({ count: 100, trimmed: true });
    callProxy.mockResolvedValue({ url: PAGE, count: 2, trimmed: 'yes' });
    await expect(createOrderLink(items)).resolves.toMatchObject({ trimmed: false });
  });

  it('counts the lines it sent when the function gives no count', async () => {
    callProxy.mockResolvedValue({ url: PAGE });
    await expect(createOrderLink(items)).resolves.toMatchObject({ count: 2, trimmed: false });
    callProxy.mockResolvedValue({ url: PAGE, count: 'many' });
    await expect(createOrderLink(items)).resolves.toMatchObject({ count: 2 });
  });

  it('refuses an address that is not Instacart\'s, or no address', async () => {
    for (const answer of [{ url: 'https://evil.example/x' }, { url: 'javascript:1' }, { url: 'http://www.instacart.com/x' }, {}, null, undefined, 'x']) {
      callProxy.mockResolvedValueOnce(answer);
      await expect(createOrderLink(items)).rejects.toThrow('Instacart sent no usable link');
    }
  });

  it('lets a failure of the call through, for the screen to word', async () => {
    const error = Object.assign(new Error('x'), { code: 'functions/unavailable' });
    callProxy.mockRejectedValue(error);
    await expect(createOrderLink(items)).rejects.toBe(error);
  });
});
