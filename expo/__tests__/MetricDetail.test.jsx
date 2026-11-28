// The body of a detail page (components/MetricDetail.jsx): it draws the page lib/metricDetail.js makes (the reading, the facts, the chart,
// "For you", the age table and the sources), and nothing else.
import React from 'react';
import { StyleSheet } from 'react-native';
import { render, fireEvent, within } from '@testing-library/react-native';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Path: 'Path' }), { virtual: true });

import MetricDetail from '../components/MetricDetail';
import { metricPage } from '../lib/metricDetail';
import { METRIC_KEYS } from '../lib/metricInfo';
import { GOOD, TRACK, WORSE } from '../components/healthStyles';
import { shiftDateKey } from '../lib/localDate';

const TODAY = '2026-11-24';
const day = (offset) => shiftDateKey(TODAY, offset);
const flatStyle = (node) => StyleSheet.flatten(node.props.style) || {};

// Four weeks of a steady record, with today a little different: resting heart rate 58 against a usual 62, sleep 7.4 h, HRV 61 against 55.
const HISTORY = {};
for (let i = 0; i < 28; i += 1) HISTORY[day(-i)] = { restingHeartRate: i === 0 ? 58 : 62, hrv: i === 0 ? 61 : 55, sleepHours: i === 0 ? 7.4 : 7 };
const RECOVERY = { source: 'WHOOP', restingHeartRate: 58, hrv: 61, sleepHours: 7.4 };

const show = (key, input = {}, props = {}) => {
  const page = metricPage(key, { today: TODAY, recovery: RECOVERY, history: HISTORY, age: 30, gender: 'Male', hydration: { glasses: 3, target: 8 }, ...input });
  return render(<MetricDetail page={page} today={TODAY} onOpenSource={jest.fn()} {...props} />);
};

describe('the top of a page', () => {
  it('shows the title, the reading with its unit, and where it came from', () => {
    const { getByText, getByTestId } = show('heart');
    expect(getByText('Resting heart rate')).toBeTruthy();
    expect(getByTestId('metric-hero-value').props.children).toBe('58');
    expect(getByTestId('metric-hero-unit').props.children).toBe('bpm');
    expect(getByTestId('metric-hero-caption').props.children).toBe('From WHOOP · today');
  });

  it('marks the title as a header for screen readers', () => {
    expect(show('sleep').getByText('Sleep').props.accessibilityRole).toBe('header');
  });

  it('says which HRV it is next to the title, and nothing when it is not known', () => {
    expect(show('hrv').getByTestId('metric-subtitle').props.children).toBe('RMSSD');
    expect(show('hrv', { recovery: { hrv: 50 } }).queryByTestId('metric-subtitle')).toBeNull();
    expect(show('heart').queryByTestId('metric-subtitle')).toBeNull();
  });

  it('shows a dash and no unit with no reading', () => {
    const { getByTestId, queryByTestId } = show('heart', { recovery: null });
    expect(getByTestId('metric-hero-value').props.children).toBe('—');
    expect(queryByTestId('metric-hero-unit')).toBeNull();
    expect(getByTestId('metric-hero-caption').props.children).toMatch(/No reading yet/);
  });

  it('shows the notes the page has, and no box when it has none', () => {
    expect(show('hydration').getByTestId('metric-notes')).toBeTruthy();
    expect(show('heart').queryByTestId('metric-notes')).toBeNull();
    expect(show('hydration').getByText('The app keeps today\'s total only, so there is no history chart for hydration yet.')).toBeTruthy();
  });
});

describe('the facts', () => {
  it('list each label, its value and its hint', () => {
    const { getByTestId } = show('heart');
    const usual = within(getByTestId('metric-fact-usual'));
    expect(usual.getByText('Against your usual')).toBeTruthy();
    expect(usual.getByText('Your usual is the average of the last 4 weeks')).toBeTruthy();
    const range = within(getByTestId('metric-fact-range'));
    expect(range.getByText('Typical, ages 26 to 35')).toBeTruthy();
    expect(getByTestId('metric-fact-range-value').props.children).toBe('62 to 75 bpm');
    expect(getByTestId('metric-fact-range-place-value').props.children).toBe('Below that range');
    expect(getByTestId('metric-fact-usual-value').props.children).toBe('\u2193 4 vs your usual 62');
  });

  it('colour a reading for the better green and for the worse orange, and a plain one black', () => {
    const better = show('sleep', { recovery: { source: 'Oura', sleepHours: 7.5 } });
    expect(flatStyle(better.getByTestId('metric-fact-against-7-value')).color).toBe(GOOD);
    const worse = show('sleep', { recovery: { source: 'Oura', sleepHours: 5.5 } });
    expect(flatStyle(worse.getByTestId('metric-fact-against-7-value')).color).toBe(WORSE);
    const plain = show('heart');
    expect(flatStyle(plain.getByTestId('metric-fact-range-value')).color).toBe('#000000');
  });

  it('are left out when there are none', () => {
    expect(show('hydration', { age: 16 }).queryByTestId('metric-facts')).toBeNull(); // under 19: no guideline to show
    expect(show('hydration').getByTestId('metric-facts')).toBeTruthy();
  });
});

describe('the chart', () => {
  it('shows the last 7 days to begin with and the last 28 when asked', () => {
    const { getByTestId, getByText, queryByText } = show('heart');
    expect(getByTestId('metric-trend')).toBeTruthy();
    expect(getByText('7-day average')).toBeTruthy();
    expect(getByTestId('metric-range-7').props.accessibilityState.selected).toBe(true);
    fireEvent.press(getByTestId('metric-range-28'));
    expect(getByText('28-day average')).toBeTruthy();
    expect(queryByText('7-day average')).toBeNull();
    expect(getByTestId('metric-range-28').props.accessibilityState.selected).toBe(true);
    expect(getByTestId('metric-range-7').props.accessibilityState.selected).toBe(false);
  });

  it('is the page\'s own reading: its title, unit and average', () => {
    const { getByTestId, getByText } = show('sleep');
    expect(getByText('Sleep trend')).toBeTruthy();
    expect(getByTestId('metric-trend-average').props.children).toBe('7.1 h');
    expect(show('heart').getByTestId('metric-trend-average').props.children).toBe('61 bpm');
    expect(show('hrv').getByTestId('metric-trend-average').props.children).toBe('56 ms');
  });

  it('says there are no readings when the record is empty', () => {
    expect(show('hrv', { history: {} }).getByTestId('metric-trend-empty').props.children).toBe('No readings in the last 7 days');
  });

  it('is not drawn for Hydration, which has no history', () => {
    const { queryByTestId } = show('hydration');
    expect(queryByTestId('metric-trend')).toBeNull();
    expect(queryByTestId('metric-range-7')).toBeNull();
  });
});

describe('For you', () => {
  // The empty page for Heart with the sentences put in by hand, so what is drawn is what is given.
  const handmade = (insights) => ({ ...metricPage('heart', { today: TODAY }), insights });
  const drawn = (insights) => render(<MetricDetail page={handmade(insights)} today={TODAY} />);
  const one = (over = {}) => ({ id: 'a', text: 'A sentence about you.', tone: null, contexts: [], ...over });

  it('has a heading and a row for each sentence, in the order given', () => {
    const { getByTestId, getByText } = drawn([one({ id: 'a', text: 'First.' }), one({ id: 'b', text: 'Second.' })]);
    const card = within(getByTestId('metric-for-you'));
    expect(card.getByText('For you')).toBeTruthy();
    expect(card.getByText('First.')).toBeTruthy();
    expect(getByText('Second.')).toBeTruthy();
    expect(getByTestId('metric-insight-a')).toBeTruthy();
    expect(getByTestId('metric-insight-b')).toBeTruthy();
  });

  it('colours the bar green for good, orange for worse, and grey for a plain finding', () => {
    const { getByTestId } = drawn([one({ id: 'good', tone: 'good' }), one({ id: 'worse', tone: 'worse' }), one({ id: 'plain', tone: null })]);
    const bar = (id) => flatStyle(getByTestId(`metric-insight-${id}-bar`)).backgroundColor;
    expect(bar('good')).toBe(GOOD);
    expect(bar('worse')).toBe(WORSE);
    expect(bar('plain')).toBe(TRACK);
  });

  it('puts the page a sourced sentence is from in front of it, under the finding', () => {
    const { getAllByTestId, getByText } = drawn([one({
      contexts: [{ by: 'Cora Health', text: 'one poor night of sleep can raise resting heart rate.' }, { by: 'MyHRV', text: 'dehydration lowers HRV.' }],
    })]);
    expect(getByText('Cora Health: one poor night of sleep can raise resting heart rate.')).toBeTruthy();
    expect(getByText('MyHRV: dehydration lowers HRV.')).toBeTruthy();
    expect(getAllByTestId('metric-insight-a-context')).toHaveLength(2);
  });

  it('says there is nothing yet, in the words the page gives, when there is nothing to say', () => {
    const { getByTestId, queryByTestId } = drawn([]);
    expect(getByTestId('metric-for-you-empty').props.children).toBe(metricPage('heart', { today: TODAY }).insightsNote);
    expect(queryByTestId('metric-insight-a')).toBeNull();
    expect(drawn([one()]).queryByTestId('metric-for-you-empty')).toBeNull();
  });

  it('draws what a real page says about this person\'s own numbers', () => {
    const { getByTestId } = show('hydration', { gender: 'Female' });
    expect(within(getByTestId('metric-insight-goal')).getByText('Your goal of 2,000 ml is 188 ml under the 2,188 ml guideline for women 19 and over, which counts all drinks.')).toBeTruthy();
    expect(within(getByTestId('metric-insight-average')).getByText('You have logged 750 ml so far today.')).toBeTruthy();
    const heart = show('heart');
    expect(heart.getByTestId('metric-insight-extremes')).toBeTruthy();
  });

  it('is drawn on every page, between the chart and the table', () => {
    for (const key of METRIC_KEYS) expect(show(key).getByTestId('metric-for-you')).toBeTruthy();
  });
});

describe('the age table', () => {
  it('draws the rows and marks the one that is the person', () => {
    const { getByTestId } = show('heart');
    const table = within(getByTestId('metric-table-by-age'));
    expect(table.getByText('Age')).toBeTruthy();
    expect(table.getByText('Typical range')).toBeTruthy();
    expect(table.getByText('26 to 35')).toBeTruthy();
    expect(getByTestId('metric-by-age-row-1').props.accessibilityState.selected).toBe(true);
    expect(getByTestId('metric-by-age-row-0').props.accessibilityState.selected).toBe(false);
    expect(flatStyle(getByTestId('metric-by-age-row-1')).backgroundColor).toBe('#F2F2F2');
    expect(table.getByText('The highlighted row is you.')).toBeTruthy();
  });

  it('has its title, the page it came from and its introduction', () => {
    const section = within(show('heart').getByTestId('metric-section-by-age'));
    expect(section.getByText('Typical resting heart rate by age')).toBeTruthy();
    expect(section.getByText('From Cora Health')).toBeTruthy();
    expect(section.getByText(/Most adults at rest are between 60 and 100 beats per minute/)).toBeTruthy();
    expect(within(show('hrv').getByTestId('metric-section-by-age')).getByText('From MyHRV')).toBeTruthy();
  });

  it('is not drawn when the person has no row in it, and Sleep and Hydration have none', () => {
    expect(show('heart', { age: null }).queryByTestId('metric-table-by-age')).toBeNull();
    expect(show('hrv', { recovery: { source: 'Apple Health', hrv: 50 } }).queryByTestId('metric-table-by-age')).toBeNull();
    expect(show('sleep').queryByTestId('metric-section-by-age')).toBeNull();
    expect(show('hydration').queryByTestId('metric-section-guideline')).toBeNull();
  });
});

describe('the sources', () => {
  it('list every page the page used, and open one in the browser when it is tapped', () => {
    const onOpenSource = jest.fn();
    const { getByTestId, queryByTestId } = show('hydration', {}, { onOpenSource });
    const sources = within(getByTestId('metric-sources'));
    expect(sources.getByText('Hydrate')).toBeTruthy();
    expect(sources.getByText('Hydration calculator')).toBeTruthy();
    expect(queryByTestId('metric-source-clevelandClinic')).toBeNull();
    fireEvent.press(getByTestId('metric-source-cdcWater'));
    expect(onOpenSource).toHaveBeenCalledTimes(1);
    expect(onOpenSource).toHaveBeenCalledWith('https://www.cdc.gov/nutrition/php/data-research/fast-facts-water-consumption.html');
  });

  it('are links for screen readers, and say they open the browser', () => {
    const link = show('heart').getByTestId('metric-source-cora');
    expect(link.props.accessibilityRole).toBe('link');
    expect(link.props.accessibilityLabel).toBe('Cora Health: Resting heart rate by age, and what it means. Opens in your browser');
  });

  it('do not fail when nothing is listening', () => {
    const page = metricPage('heart', { today: TODAY, age: 30 });
    const { getByTestId } = render(<MetricDetail page={page} />);
    expect(() => fireEvent.press(getByTestId('metric-source-cora'))).not.toThrow();
  });

  it('are not drawn at all when the page used none', () => {
    const { queryByTestId, queryByText } = render(<MetricDetail page={metricPage('heart', { today: TODAY })} today={TODAY} />);
    expect(queryByTestId('metric-sources')).toBeNull();
    expect(queryByText('Sources')).toBeNull();
  });
});

describe('the foot of a page', () => {
  it('says it is not medical advice', () => {
    expect(show('heart').getByTestId('metric-disclaimer').props.children).toMatch(/not medical advice/);
  });
});

describe('every page', () => {
  it.each(METRIC_KEYS)('draws %s with no data at all, and with data', (key) => {
    const empty = render(<MetricDetail page={metricPage(key, { today: TODAY })} today={TODAY} />);
    expect(empty.getByTestId(`metric-detail-${key}`)).toBeTruthy();
    expect(empty.getByTestId('metric-for-you')).toBeTruthy();
    const full = show(key);
    expect(full.getByTestId(`metric-detail-${key}`)).toBeTruthy();
  });
});
