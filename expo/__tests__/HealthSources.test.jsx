// The Health information sources screen (app/profile/health-sources.jsx), reached from Settings (About). The Heart, Sleep, Resting HRV and
// Hydration detail pages do not show where their general information came from; this lists it, by page, with a link to each.
import React from 'react';
import { Linking } from 'react-native';
import { act, fireEvent, render, within } from '@testing-library/react-native';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('expo-router', () => ({ router: { back: jest.fn(), replace: jest.fn(), push: jest.fn(), canGoBack: jest.fn(() => true) } }), { virtual: true });
jest.mock('react-native-safe-area-context', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return { SafeAreaView: (props) => mockReact.createElement(mockRn.View, null, props.children) };
}, { virtual: true });

import HealthSources from '../app/profile/health-sources';
import { INFO, METRIC_KEYS, SOURCES, SOURCE_PAGES } from '../lib/metricInfo';

const { router } = require('expo-router');

let openURL;
beforeEach(() => {
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  router.back.mockClear();
  router.replace.mockClear();
  router.canGoBack.mockReturnValue(true);
});
afterEach(() => openURL.mockRestore());

describe('the list', () => {
  it('has a title, and says the pages\' general information comes from these pages and that none of it is medical advice', () => {
    const { getByText, getByTestId } = render(<HealthSources />);
    expect(getByText('Health information sources').props.accessibilityRole).toBe('header');
    expect(getByTestId('health-sources-intro').props.children).toMatch(/general information on the Heart, Sleep, Resting HRV and Hydration pages/);
    expect(getByTestId('health-sources-intro').props.children).toMatch(/your own readings/);
    expect(getByTestId('health-sources-intro').props.children).toMatch(/none of it is medical advice/i);
  });

  it('has a block for each detail page, in the order of the pages, under the page\'s own title', () => {
    const { getByTestId } = render(<HealthSources />);
    for (const key of METRIC_KEYS) expect(within(getByTestId(`health-sources-${key}`)).getByText(INFO[key].title)).toBeTruthy();
  });

  it('lists each source under the page that used it, with its name, its title and what the page took from it', () => {
    const { getByTestId } = render(<HealthSources />);
    for (const page of SOURCE_PAGES) {
      const block = within(getByTestId(`health-sources-${page.key}`));
      for (const entry of page.sources) {
        const row = within(getByTestId(`health-source-${entry.id}`));
        expect(row.getByText(SOURCES[entry.id].name)).toBeTruthy();
        expect(row.getByText(SOURCES[entry.id].title)).toBeTruthy();
        expect(row.getByText(entry.use)).toBeTruthy();
        expect(block.getByTestId(`health-source-${entry.id}`)).toBeTruthy();
      }
    }
  });

  it('lists every source there is, once', () => {
    const { UNSAFE_root } = render(<HealthSources />);
    const rows = UNSAFE_root.findAll((n) => typeof n.props.testID === 'string' && /^health-source-/.test(n.props.testID) && n.type === 'View');
    expect(rows.map((n) => n.props.testID.replace('health-source-', '')).sort()).toEqual(Object.keys(SOURCES).sort());
  });

  it('puts the two CDC pages under the two pages that used them, each its own link', () => {
    const { getByTestId } = render(<HealthSources />);
    expect(within(getByTestId('health-sources-sleep')).getByTestId('health-source-cdcSleep')).toBeTruthy();
    expect(within(getByTestId('health-sources-hydration')).getByTestId('health-source-cdcWater')).toBeTruthy();
  });
});

describe('a link', () => {
  it('opens the page in the browser', () => {
    const { getByTestId } = render(<HealthSources />);
    fireEvent.press(getByTestId('health-source-cora'));
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(openURL).toHaveBeenCalledWith('https://www.corahealth.app/heart-rate/80-bpm');
  });

  it('opens each source at its own address', () => {
    const { getByTestId } = render(<HealthSources />);
    for (const id of Object.keys(SOURCES)) {
      openURL.mockClear();
      fireEvent.press(getByTestId(`health-source-${id}`));
      expect(openURL).toHaveBeenCalledWith(SOURCES[id].url);
    }
  });

  it('is a link for screen readers, and says it opens the browser', () => {
    const link = render(<HealthSources />).getByTestId('health-source-myhrv');
    expect(link.props.accessibilityRole).toBe('link');
    expect(link.props.accessibilityLabel).toBe('MyHRV: HRV numbers by age. Opens in your browser');
  });

  it('does not crash when the phone cannot open it', async () => {
    openURL.mockRejectedValue(new Error('no browser'));
    const { getByTestId } = render(<HealthSources />);
    await act(async () => { fireEvent.press(getByTestId('health-source-cora')); });
    expect(getByTestId('health-source-cora')).toBeTruthy();
  });
});

describe('the back button', () => {
  it('goes back, and can be found by screen readers', () => {
    const { getByTestId } = render(<HealthSources />);
    expect(getByTestId('health-sources-back').props.accessibilityLabel).toBe('Back');
    fireEvent.press(getByTestId('health-sources-back'));
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('goes to Profile when there is nothing to go back to', () => {
    router.canGoBack.mockReturnValue(false);
    fireEvent.press(render(<HealthSources />).getByTestId('health-sources-back'));
    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/profile');
  });
});
