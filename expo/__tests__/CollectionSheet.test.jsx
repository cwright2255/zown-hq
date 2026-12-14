import React from 'react';
import { Modal } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 12, left: 0, right: 0 }),
}), { virtual: true });

import CollectionSheet from '../components/recipes/CollectionSheet';

const collections = [
  { id: 'a', name: 'Desserts', recipeIds: ['r1', 'r2'], createdAt: 1 },
  { id: 'b', name: 'Weeknight', recipeIds: [], createdAt: 2 },
];

const open = (props = {}) => {
  const handlers = { onToggle: jest.fn(), onCreate: jest.fn(() => ({ ok: true })), onClose: jest.fn() };
  const utils = render(<CollectionSheet recipeName="Pancakes" collections={collections} memberOf={['a']} {...handlers} {...props} />);
  return { ...utils, ...handlers, ...props };
};

describe('CollectionSheet', () => {
  it('names the recipe and lists the collections with how many recipes are in each', () => {
    const utils = open();
    expect(utils.getByText('Add to a collection')).toBeTruthy();
    expect(utils.getByTestId('collection-recipe').props.children).toBe('Pancakes');
    expect(utils.getByText('Desserts')).toBeTruthy();
    expect(utils.getByText('Weeknight')).toBeTruthy();
    expect(utils.getByText('2')).toBeTruthy();
    expect(utils.getByText('0')).toBeTruthy();
  });

  it('shows the collections the recipe is in as ticked, for a screen reader too', () => {
    const utils = open();
    expect(utils.getByTestId('collection-row-a').props.accessibilityState).toEqual({ checked: true });
    expect(utils.getByTestId('collection-row-b').props.accessibilityState).toEqual({ checked: false });
    expect(utils.getByTestId('collection-row-a').props.accessibilityRole).toBe('checkbox');
    expect(utils.getByTestId('collection-row-a').props.accessibilityLabel).toBe('Desserts');
  });

  it('puts the recipe in a collection it is not in, and takes it out of one it is in', () => {
    const utils = open();
    fireEvent.press(utils.getByTestId('collection-row-b'));
    expect(utils.onToggle).toHaveBeenLastCalledWith('b', true);
    fireEvent.press(utils.getByTestId('collection-row-a'));
    expect(utils.onToggle).toHaveBeenLastCalledWith('a', false);
  });

  it('says there are no collections yet, and still lets the first one be made', () => {
    const utils = open({ collections: [], memberOf: [] });
    expect(utils.getByTestId('collection-empty')).toBeTruthy();
    fireEvent.changeText(utils.getByTestId('collection-input'), 'Brunch');
    fireEvent.press(utils.getByTestId('collection-create'));
    expect(utils.onCreate).toHaveBeenCalledWith('Brunch');
  });

  it('does not show the empty line when there are collections', () => {
    expect(open().queryByTestId('collection-empty')).toBeNull();
  });

  it('makes a collection from the box and empties the box', () => {
    const utils = open();
    fireEvent.changeText(utils.getByTestId('collection-input'), '  Brunch ');
    fireEvent.press(utils.getByTestId('collection-create'));
    expect(utils.onCreate).toHaveBeenCalledWith('  Brunch ');
    expect(utils.getByTestId('collection-input').props.value).toBe('');
    expect(utils.queryByTestId('collection-problem')).toBeNull();
  });

  it('makes one when the keyboard\'s Done key is pressed', () => {
    const utils = open();
    fireEvent.changeText(utils.getByTestId('collection-input'), 'Brunch');
    fireEvent(utils.getByTestId('collection-input'), 'submitEditing');
    expect(utils.onCreate).toHaveBeenCalledWith('Brunch');
  });

  it('does nothing for a name of only spaces, and keeps the button off', () => {
    const utils = open();
    expect(utils.getByTestId('collection-create').props.accessibilityState).toEqual({ disabled: true });
    fireEvent.changeText(utils.getByTestId('collection-input'), '   ');
    fireEvent.press(utils.getByTestId('collection-create'));
    fireEvent(utils.getByTestId('collection-input'), 'submitEditing');
    expect(utils.onCreate).not.toHaveBeenCalled();
    fireEvent.changeText(utils.getByTestId('collection-input'), 'Brunch');
    expect(utils.getByTestId('collection-create').props.accessibilityState).toEqual({ disabled: false });
  });

  it('says why a name was refused, keeps what was typed, and clears the message when typing again', () => {
    const utils = open({ onCreate: jest.fn(() => ({ ok: false, reason: 'taken' })) });
    fireEvent.changeText(utils.getByTestId('collection-input'), 'desserts');
    fireEvent.press(utils.getByTestId('collection-create'));
    expect(utils.getByTestId('collection-problem').props.children).toMatch(/already have a collection/i);
    expect(utils.getByTestId('collection-input').props.value).toBe('desserts');
    fireEvent.changeText(utils.getByTestId('collection-input'), 'dessert');
    expect(utils.queryByTestId('collection-problem')).toBeNull();
  });

  it('says so in general words when no reason came back', () => {
    const utils = open({ onCreate: jest.fn(() => undefined) });
    fireEvent.changeText(utils.getByTestId('collection-input'), 'Brunch');
    fireEvent.press(utils.getByTestId('collection-create'));
    expect(utils.getByTestId('collection-problem').props.children).toMatch(/could not be made/i);
  });

  it('limits the name to 40 characters', () => {
    expect(open().getByTestId('collection-input').props.maxLength).toBe(40);
  });

  it('closes from Done, from the dark area behind it and from the back button', () => {
    const utils = open();
    fireEvent.press(utils.getByTestId('collection-done'));
    expect(utils.onClose).toHaveBeenCalledTimes(1);
    fireEvent.press(utils.getByLabelText('Close'));
    expect(utils.onClose).toHaveBeenCalledTimes(2);
    utils.UNSAFE_getByType(Modal).props.onRequestClose();
    expect(utils.onClose).toHaveBeenCalledTimes(3);
  });

  it('does not name a recipe when none is given', () => {
    expect(open({ recipeName: undefined }).queryByTestId('collection-recipe')).toBeNull();
  });
});
