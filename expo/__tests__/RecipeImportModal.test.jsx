// The Import Recipe window: that the Import button stays above the keyboard, where the Paste buttons sit, and what each one does.
import React from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';
import { act, fireEvent, render, within } from '@testing-library/react-native';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? false : name) }), { virtual: true });
jest.mock('@/services/recipeExtractionService', () => ({
  __esModule: true,
  default: {
    extractRecipeFromUrl: (...a) => global.__svc.extractRecipeFromUrl(...a),
    extractRecipeFromText: (...a) => global.__svc.extractRecipeFromText(...a),
    handleSharedContent: (...a) => global.__svc.handleSharedContent(...a),
    detectPlatform: () => 'website',
    getLastDiagnostic: () => '',
  },
}));
jest.mock('@/store/recipeStore', () => ({ useRecipeStore: () => global.__recipes }));
jest.mock('@/store/userStore', () => ({ useUserStore: () => ({ user: { uid: 'u1' } }) }));

import RecipeImportModal from '../components/RecipeImportModal';

const URL_PLACEHOLDER = 'https://instagram.com/p/recipe-post...';
const TEXT_PLACEHOLDER = /^Ingredients:/;

const open = (props = {}) => {
  global.__svc = {
    extractRecipeFromUrl: jest.fn(async () => ({ name: 'Soup' })),
    extractRecipeFromText: jest.fn(async () => ({ name: 'Cake' })),
    handleSharedContent: jest.fn(async () => 'pasted words'),
  };
  global.__recipes = { addRecipe: jest.fn(async () => ({ id: 'r1' })) };
  const onClose = jest.fn();
  const onSuccess = jest.fn();
  const utils = render(<RecipeImportModal visible onClose={onClose} onSuccess={onSuccess} {...props} />);
  return { utils, onClose, onSuccess };
};
const flush = () => act(async () => { await new Promise((resolve) => setImmediate(resolve)); });
const toText = (utils) => fireEvent.press(utils.getByText('From Text'));

beforeEach(() => { jest.spyOn(Alert, 'alert').mockImplementation(() => {}); });
afterEach(() => { jest.restoreAllMocks(); });

describe('the layout', () => {
  it('moves up with the keyboard, so the Import button is never behind it', () => {
    const { utils } = open();
    const kav = utils.UNSAFE_getByType(KeyboardAvoidingView);
    expect(kav.props.behavior).toBe('padding');
    expect(within(kav).getByTestId('import-submit')).toBeTruthy();
    expect(within(kav).getByTestId('import-scroll')).toBeTruthy();
  });

  it('keeps the Import button outside the scrolling inputs, in its own bar under them', () => {
    const { utils } = open();
    const scroll = utils.UNSAFE_getByType(ScrollView);
    expect(within(scroll).queryByTestId('import-submit')).toBeNull();
    expect(within(utils.getByTestId('import-action-bar')).getByTestId('import-submit')).toBeTruthy();
    toText(utils);
    expect(within(utils.UNSAFE_getByType(ScrollView)).queryByTestId('import-submit')).toBeNull();
    expect(within(utils.getByTestId('import-action-bar')).getByTestId('import-submit')).toBeTruthy();
  });

  it('has one Import button, whichever tab is open', () => {
    const { utils } = open();
    expect(utils.getAllByText('Import Recipe').filter((n) => n.props.children === 'Import Recipe')).toHaveLength(2); // the title and the button
    expect(utils.getAllByTestId('import-submit')).toHaveLength(1);
    toText(utils);
    expect(utils.getAllByTestId('import-submit')).toHaveLength(1);
  });

  it('lets a tap on a button through while the keyboard is up, and closes the keyboard when the inputs are dragged', () => {
    const { utils } = open();
    const scroll = utils.getByTestId('import-scroll');
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
    expect(scroll.props.keyboardDismissMode).toBe('on-drag');
  });

  it('puts the Paste button of the text tab under the box, at its right edge, and not pushed in like the one beside the link box', () => {
    const { utils } = open();
    const beside = StyleSheet.flatten(utils.getByTestId('import-paste-url').props.style);
    expect(beside.marginLeft).toBe(12);
    toText(utils);
    const below = StyleSheet.flatten(utils.getByTestId('import-paste-text').props.style);
    expect(below.alignSelf).toBe('flex-end');
    expect(below.marginLeft).toBe(0);
    expect(below.marginTop).toBeGreaterThan(0);
  });

  it('lists the supported platforms at the end of the scrolling part', () => {
    const { utils } = open();
    expect(within(utils.UNSAFE_getByType(ScrollView)).getByText('Supported Platforms')).toBeTruthy();
  });
});

describe('importing', () => {
  it('cannot import until something is typed, on either tab', () => {
    const { utils } = open();
    fireEvent.press(utils.getByTestId('import-submit'));
    expect(global.__svc.extractRecipeFromUrl).not.toHaveBeenCalled();
    toText(utils);
    fireEvent.press(utils.getByTestId('import-submit'));
    expect(global.__svc.extractRecipeFromText).not.toHaveBeenCalled();
  });

  it('imports a link, saves the recipe to the account and closes', async () => {
    const { utils, onClose, onSuccess } = open();
    fireEvent.changeText(utils.getByPlaceholderText(URL_PLACEHOLDER), '  https://example.com/soup  ');
    fireEvent.press(utils.getByTestId('import-submit'));
    await flush();
    expect(global.__svc.extractRecipeFromUrl).toHaveBeenCalledWith('https://example.com/soup');
    expect(global.__recipes.addRecipe).toHaveBeenCalledWith({ name: 'Soup' }, 'u1');
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('imports pasted recipe text from the text tab', async () => {
    const { utils, onClose } = open();
    toText(utils);
    fireEvent.changeText(utils.getByPlaceholderText(TEXT_PLACEHOLDER), 'Ingredients: flour');
    fireEvent.press(utils.getByTestId('import-submit'));
    await flush();
    expect(global.__svc.extractRecipeFromText).toHaveBeenCalledWith('Ingredients: flour');
    expect(global.__recipes.addRecipe).toHaveBeenCalledWith({ name: 'Cake' }, 'u1');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('says so when no recipe could be found, and stays open', async () => {
    const { utils, onClose } = open();
    global.__svc.extractRecipeFromUrl.mockResolvedValueOnce(null);
    fireEvent.changeText(utils.getByPlaceholderText(URL_PLACEHOLDER), 'https://example.com/nothing');
    fireEvent.press(utils.getByTestId('import-submit'));
    await flush();
    expect(Alert.alert).toHaveBeenCalledWith('No Recipe Found', expect.stringContaining('Could not extract a recipe from this URL'));
    expect(global.__recipes.addRecipe).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows that it is working, and cannot be pressed twice', async () => {
    const { utils } = open();
    let finish;
    global.__svc.extractRecipeFromUrl.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    fireEvent.changeText(utils.getByPlaceholderText(URL_PLACEHOLDER), 'https://example.com/slow');
    fireEvent.press(utils.getByTestId('import-submit'));
    await flush();
    expect(utils.getByText('Extracting Recipe...')).toBeTruthy();
    expect(utils.getByText('Analyzing content and extracting recipe...')).toBeTruthy();
    fireEvent.press(utils.getByTestId('import-submit'));
    expect(global.__svc.extractRecipeFromUrl).toHaveBeenCalledTimes(1);
    await act(async () => { finish(null); });
  });
});

describe('Paste', () => {
  it('fills the link box on the link tab and the text box on the text tab', async () => {
    const { utils } = open();
    fireEvent.press(utils.getByTestId('import-paste-url'));
    await flush();
    expect(utils.getByPlaceholderText(URL_PLACEHOLDER).props.value).toBe('pasted words');
    toText(utils);
    fireEvent.press(utils.getByTestId('import-paste-text'));
    await flush();
    expect(utils.getByPlaceholderText(TEXT_PLACEHOLDER).props.value).toBe('pasted words');
  });
});
