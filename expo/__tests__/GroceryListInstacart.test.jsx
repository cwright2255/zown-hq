import React from 'react';
import { Alert, Linking } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? false : name) }), { virtual: true });
jest.mock('react-native-safe-area-context', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return { SafeAreaView: ({ children, style }) => mockReact.createElement(mockRn.View, { style }, children) };
}, { virtual: true });
jest.mock('@/store/recipeStore', () => ({ useRecipeStore: () => global.__recipes }));
jest.mock('@/services/instacartService', () => ({ createOrderLink: jest.fn() }));
// The switch is read when the list is drawn, so a test can turn it off. It is on unless a test says otherwise.
jest.mock('@/lib/instacartSwitch', () => ({ get INSTACART_ORDERING_ON() { return global.__instacartOrdering !== false; } }));

import GroceryListButton from '../components/GroceryListButton';
import { createOrderLink } from '@/services/instacartService';

const PAGE = 'https://www.instacart.com/store/shopping_lists/1234';
const line = (extra) => ({
  id: 'g1', ingredient: 'flour', amount: 2, unit: 'cup', recipes: ['Pancakes'], recipeIds: ['r1'],
  checked: false, category: 'Grains & Bread', ...extra,
});

const open = (extra = {}) => {
  global.__recipes = {
    groceryList: [],
    savedRecipes: [{ id: 'r1', name: 'Pancakes', servings: 4 }],
    toggleGroceryItem: jest.fn(),
    removeGroceryItem: jest.fn(),
    clearGroceryList: jest.fn(),
    generateGroceryList: jest.fn(),
    loadGroceryList: jest.fn(),
    ...extra,
  };
  const utils = render(<GroceryListButton />);
  fireEvent.press(utils.getByTestId('grocery-open'));
  return utils;
};

let alert;
let openURL;
beforeEach(() => {
  global.__instacartOrdering = true;
  createOrderLink.mockReset();
  createOrderLink.mockResolvedValue({ url: PAGE, count: 1, trimmed: false });
  alert = jest.spyOn(Alert, 'alert');
  alert.mockReset();
  alert.mockImplementation(() => {});
  // React Native's own test setup already makes Linking.openURL a mock, so the calls of an earlier test are cleared by hand.
  openURL = jest.spyOn(Linking, 'openURL');
  openURL.mockReset();
  openURL.mockResolvedValue(true);
});
afterEach(() => { jest.restoreAllMocks(); });

const press = async (utils) => {
  await act(async () => { fireEvent.press(utils.getByTestId('grocery-instacart')); });
};

describe('the Order with Instacart button, switched off', () => {
  it('is not shown, with items still to buy, until Instacart ordering is switched on', () => {
    global.__instacartOrdering = false;
    const utils = open({ groceryList: [line(), line({ id: 'g2', ingredient: 'milk' })] });
    expect(utils.queryByTestId('grocery-instacart')).toBeNull();
    expect(utils.queryByTestId('grocery-instacart-note')).toBeNull();
    expect(utils.queryByText(/flour/i)).toBeTruthy(); // the list itself is still there
  });
});

describe('the Order with Instacart button', () => {
  it('is there when something is still to buy, and says what is sent', () => {
    const utils = open({ groceryList: [line(), line({ id: 'g2', ingredient: 'milk' }), line({ id: 'g3', checked: true })] });
    expect(utils.getByText('Order with Instacart')).toBeTruthy();
    expect(utils.getByTestId('grocery-instacart-note').props.children.join('')).toBe(
      'Sends the names and amounts of the 2 items you still need to Instacart. You pick the store and check out there.',
    );
  });

  it('says 1 item for a single line', () => {
    const utils = open({ groceryList: [line()] });
    expect(utils.getByTestId('grocery-instacart-note').props.children.join('')).toMatch(/the 1 item you still need/);
  });

  it('is not there for an empty list, or one that is all ticked off', () => {
    expect(open().queryByTestId('grocery-instacart')).toBeNull();
    expect(open({ groceryList: [line({ checked: true })] }).queryByTestId('grocery-instacart')).toBeNull();
  });

  it('steps aside while recipes are being picked, and is back after', () => {
    const utils = open({ groceryList: [line()] });
    fireEvent.press(utils.getByText('Add from Recipes'));
    expect(utils.queryByTestId('grocery-instacart')).toBeNull();
    fireEvent.press(utils.getByText('Cancel'));
    expect(utils.getByTestId('grocery-instacart')).toBeTruthy();
  });

  it('sends only the lines still to buy, then opens the page it gets back', async () => {
    const utils = open({
      groceryList: [
        line(),
        line({ id: 'g2', ingredient: 'milk', amount: 1.5, unit: 'cup' }),
        line({ id: 'g3', ingredient: 'sugar', checked: true }),
        line({ id: 'g4', ingredient: 'salt', amount: null, unit: '' }),
      ],
    });
    createOrderLink.mockResolvedValue({ url: PAGE, count: 3, trimmed: false });
    await press(utils);
    expect(createOrderLink).toHaveBeenCalledTimes(1);
    expect(createOrderLink).toHaveBeenCalledWith([
      { name: 'flour', quantity: 2, unit: 'cup' },
      { name: 'milk', quantity: 1.5, unit: 'cup' },
      { name: 'salt', quantity: null, unit: '' },
    ]);
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(openURL).toHaveBeenCalledWith(PAGE);
    expect(alert).not.toHaveBeenCalled();
  });

  it('does not send the recipes, or anything but the names and amounts', async () => {
    const utils = open({ groceryList: [line({ recipes: ['Grandma\'s pancakes'], recipeIds: ['r-private'] })] });
    await press(utils);
    expect(JSON.stringify(createOrderLink.mock.calls)).not.toMatch(/Grandma|r-private|Pancakes/);
  });

  it('shows it is working, and ignores a second press until it is done', async () => {
    let finish;
    createOrderLink.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const utils = open({ groceryList: [line()] });
    await act(async () => { fireEvent.press(utils.getByTestId('grocery-instacart')); });
    expect(utils.queryByText('Order with Instacart')).toBeNull();
    await act(async () => { fireEvent.press(utils.getByTestId('grocery-instacart')); });
    expect(createOrderLink).toHaveBeenCalledTimes(1);
    await act(async () => { finish({ url: PAGE, count: 1, trimmed: false }); });
    await waitFor(() => expect(utils.getByText('Order with Instacart')).toBeTruthy());
    expect(openURL).toHaveBeenCalledTimes(1);
  });

  it('can be used again after an order', async () => {
    const utils = open({ groceryList: [line()] });
    await press(utils);
    await press(utils);
    expect(createOrderLink).toHaveBeenCalledTimes(2);
    expect(openURL).toHaveBeenCalledTimes(2);
  });

  it('says some of the list was left off, after opening the page, when there were too many', async () => {
    createOrderLink.mockResolvedValue({ url: PAGE, count: 100, trimmed: true });
    const utils = open({ groceryList: [line()] });
    await press(utils);
    expect(openURL).toHaveBeenCalledWith(PAGE);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith('Part of your list', expect.stringMatching(/first 100 are on the page/));
  });

  it.each([
    ['unauthenticated', 'Sign in to order with Instacart.'],
    ['functions/failed-precondition', 'Ordering with Instacart is not set up yet.'],
    ['functions/unavailable', 'Instacart could not be reached. Check your connection and try again.'],
    ['functions/internal', 'Something went wrong opening Instacart. Please try again in a moment.'],
  ])('says what went wrong for %s, and opens nothing', async (code, words) => {
    createOrderLink.mockRejectedValue(Object.assign(new Error('Instacart request failed: 401'), { code }));
    const utils = open({ groceryList: [line()] });
    await press(utils);
    expect(openURL).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith('Could not open Instacart', words);
    expect(JSON.stringify(alert.mock.calls)).not.toMatch(/401/);
  });

  it('says so when the phone cannot open the page, and lets the person try again', async () => {
    openURL.mockRejectedValueOnce(new Error('no handler'));
    const utils = open({ groceryList: [line()] });
    await press(utils);
    expect(alert).toHaveBeenCalledWith('Could not open Instacart', 'Something went wrong opening Instacart. Please try again in a moment.');
    await press(utils);
    expect(openURL).toHaveBeenCalledTimes(2);
  });

  it('does not touch the list: nothing is ticked, removed or cleared by ordering', async () => {
    const utils = open({ groceryList: [line()] });
    await press(utils);
    expect(global.__recipes.toggleGroceryItem).not.toHaveBeenCalled();
    expect(global.__recipes.removeGroceryItem).not.toHaveBeenCalled();
    expect(global.__recipes.clearGroceryList).not.toHaveBeenCalled();
  });
});
