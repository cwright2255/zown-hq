// The recipe page's bar at the bottom (the meal pills and Log This Meal) against the floating navigation: the page shows the navigation
// (lib/bottomNavigationRoutes.js), which floats over the bottom of the screen, so the bar has to stand above it, and the list has to scroll clear of
// the bar. Before this the bar sat 24 from the bottom, under the navigation. lib/bottomNavigationLayout.js has the numbers.
import React from 'react';
import { Platform, ScrollView, StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => global.__params,
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/recipe/r5',
  router: { back: jest.fn(), push: jest.fn() },
}), { virtual: true });
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: () => <Text>icon</Text> };
}, { virtual: true });
jest.mock('@/components/ScreenHeader', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return { __esModule: true, default: () => mockReact.createElement(mockRn.View) };
});
jest.mock('@/store/nutritionStore', () => ({ useNutritionStore: () => global.__nutrition }));
jest.mock('@/store/recipeStore', () => ({ useRecipeStore: () => global.__recipes }));
jest.mock('@/store/mealPlanStore', () => ({ useMealPlanStore: { getState: () => global.__plan } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 10, bottom: 5, left: 0, right: 0 }),
}), { virtual: true });
jest.mock('@/components/GroceryListButton', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return { __esModule: true, default: () => mockReact.createElement(mockRn.View) };
});
jest.mock('@/store/userStore', () => ({ useUserStore: () => ({ user: global.__user }) }));
jest.mock('@/components/CookingMode', () => ({ __esModule: true, default: () => null }));

import RecipeDetailScreen from '../app/recipe/[id]';
import BottomNavigation from '../components/BottomNavigation';
import { navClearance, navTop, NAV_BAR_HEIGHT, NAV_BADGE_RISE, navBottomOffset } from '../lib/bottomNavigationLayout';

const RECIPE = {
  id: 'r5', name: 'Turkey Chili', prepTime: 30, servings: 4,
  ingredients: [{ name: 'turkey', amount: 1, unit: 'lb' }], instructions: ['Cook it.', 'Eat it.'],
  calories: 420, protein: 38, carbs: 30, fat: 12, hasNutritionEstimate: true,
};

function openRecipe() {
  global.__params = { id: RECIPE.id };
  global.__nutrition = { addFoodToMeal: jest.fn() };
  global.__user = { uid: 'u1' };
  global.__plan = { addRecipe: jest.fn(() => ({ ok: true })), startSync: jest.fn() };
  global.__recipes = { savedRecipes: [RECIPE], loadRecipes: jest.fn(), groceryList: [], addToGroceryList: jest.fn() };
  return render(<RecipeDetailScreen />);
}

const originalOS = Platform.OS;
afterEach(() => { Platform.OS = originalOS; });

// The row of four meal pills (about 34 high), 10, and the 56-high button.
const BAR_CONTENT = 34 + 10 + 56;

describe.each([['ios'], ['android']])('on %s', (os) => {
  beforeEach(() => { Platform.OS = os; });

  it('stands the meal pills and Log This Meal above the floating navigation', () => {
    const recipe = openRecipe();
    const bar = StyleSheet.flatten(recipe.getByTestId('recipe-action-bar').props.style);
    expect(bar.position).toBe('absolute');
    expect(bar.bottom).toBe(navClearance(os));
    expect(bar.bottom).toBeGreaterThan(navTop(os));
  });

  it('lets the list scroll clear of the bar, with 16 to spare', () => {
    const recipe = openRecipe();
    const bar = StyleSheet.flatten(recipe.getByTestId('recipe-action-bar').props.style);
    const content = StyleSheet.flatten(recipe.UNSAFE_getAllByType(ScrollView)[0].props.contentContainerStyle);
    expect(content.paddingBottom).toBeGreaterThanOrEqual(bar.bottom + BAR_CONTENT + 16);
  });

  it('still holds the four meal pills and the Log This Meal button', () => {
    const recipe = openRecipe();
    ['breakfast', 'lunch', 'dinner', 'snack'].forEach((id) => expect(recipe.getByTestId(`recipe-slot-${id}`)).toBeTruthy());
    expect(recipe.getByText('Log This Meal')).toBeTruthy();
  });
});

// The navigation reads the platform once, when it is loaded, and Jest loads it as an iPhone: the real bar is held against the page on that.
describe('the real navigation', () => {
  it('is covered by the bar standing above it: its offset, its bar and the middle button that sticks out', () => {
    expect(Platform.OS).toBe('ios');
    const nav = render(<BottomNavigation />);
    const wrapper = StyleSheet.flatten(nav.getByTestId('bottom-navigation').props.style);
    const navBar = StyleSheet.flatten(nav.getByTestId('bottom-navigation-bar').props.style);
    expect(wrapper.bottom).toBe(navBottomOffset('ios'));
    expect(navBar.minHeight).toBe(NAV_BAR_HEIGHT);
    const covered = wrapper.bottom + navBar.minHeight + NAV_BADGE_RISE;
    nav.unmount();

    const recipe = openRecipe();
    const bar = StyleSheet.flatten(recipe.getByTestId('recipe-action-bar').props.style);
    expect(bar.bottom).toBeGreaterThanOrEqual(covered);
  });
});
