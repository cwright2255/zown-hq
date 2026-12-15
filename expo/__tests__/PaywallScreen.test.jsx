// The plans screen (app/paywall.jsx): the three plans with what each includes, which one the person has, and the buttons to move up.
// Until purchases are connected the buttons say "Coming soon" and do nothing. Under the plans, the message packs a person can add to their
// AI messages (lib/messagePacks.js; Legend sees the member-price ones), with the bonus messages they have left.
import React from 'react';
import { Alert, Text } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn() },
  useLocalSearchParams: () => global.__params,
}), { virtual: true });
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('react-native-safe-area-context', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return { SafeAreaView: (props) => mockReact.createElement(mockRn.View, null, props.children) };
}, { virtual: true });
jest.mock('../services/purchases', () => ({
  get PURCHASES_ENABLED() { return global.__purchasesOn; },
  get MESSAGE_PACKS_ENABLED() { return global.__packsOn; },
  purchasePlan: (...args) => global.__purchasePlan(...args),
  purchaseMessagePack: (...args) => global.__purchasePack(...args),
}));
jest.mock('../src/services/analytics', () => ({
  ...jest.requireActual('../src/services/analytics'),
  logPaywallViewed: (...args) => global.__logPaywallViewed(...args),
}));
jest.mock('../src/config/firebase', () => ({ db: {} }));
jest.mock('firebase/firestore', () => ({}));
jest.mock('../services/callProxy', () => ({ callProxy: (...a) => global.__call(...a) }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));

import { router } from 'expo-router';
import PaywallScreen from '../app/paywall';
import { useEntitlementStore } from '../store/entitlementStore';
import { usePremiumStore } from '../store/premiumStore';
import { packsIntroFor } from '../lib/messagePacks';

const plan = (tier) => ({ tier, status: 'active', expiresAt: null, source: 'manual' });
const as = (tier) => act(() => { useEntitlementStore.setState({ plan: tier === 'free' ? null : plan(tier), isLoaded: true }); });
const textIn = (utils, testID) => utils.getByTestId(testID).findAll((n) => n.type === 'Text').map((n) => [].concat(n.props.children).join(''));
// The Pressable itself, so its onPress can be called the way the phone would, without the disabled switch standing in the way.
const pressableOf = (utils, testID) => {
  let node = utils.getByTestId(testID);
  while (node && typeof node.props.onPress !== 'function') node = node.parent;
  return node;
};
const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });

beforeEach(() => {
  jest.clearAllMocks();
  global.__params = {};
  global.__purchasesOn = false;
  global.__packsOn = false;
  global.__purchasePlan = jest.fn(async () => ({ ok: true }));
  global.__purchasePack = jest.fn(async () => ({ ok: true }));
  act(() => { usePremiumStore.setState({ aiMessages: 0, coins: 0, redeeming: null }); });
  global.__call = jest.fn(async () => ({ status: 'redeemed' }));
  global.__logPaywallViewed = jest.fn();
  router.canGoBack.mockReturnValue(true);
  as('free');
});
afterEach(() => {
  delete global.__params; delete global.__purchasesOn; delete global.__packsOn; delete global.__purchasePlan; delete global.__purchasePack; delete global.__logPaywallViewed; delete global.__call;
});

describe('the three plans', () => {
  it('shows Free, Pro and Legend, each with what it includes', () => {
    const utils = render(<PaywallScreen />);
    expect(textIn(utils, 'plan-free')).toEqual(expect.arrayContaining(['Free', 'Log workouts, runs, hikes and meals', 'No AI messages included: add a message pack when you want them']));
    expect(textIn(utils, 'plan-pro')).toEqual(expect.arrayContaining(['Pro', 'Everything in Free', '300 AI messages a month', 'AI workout plans', 'Analytics', 'Meal photo scan', 'Recipe import', 'Body scan and 3D body']));
    expect(textIn(utils, 'plan-legend')).toEqual(expect.arrayContaining(['Legend', 'Everything in Pro', '750 AI messages a month', 'Message packs at a member price']));
  });

  it('lists a feature under its own plan only', () => {
    const utils = render(<PaywallScreen />);
    expect(textIn(utils, 'plan-free')).not.toContain('Body scan and 3D body');
    expect(textIn(utils, 'plan-legend')).not.toContain('Body scan and 3D body');
    expect(textIn(utils, 'plan-free')).not.toContain('Analytics');
    expect(textIn(utils, 'plan-free')).not.toContain('Meal photo scan');
    expect(textIn(utils, 'plan-free')).not.toContain('Recipe import');
    expect(textIn(utils, 'plan-legend')).not.toContain('Recipe import');
  });

  it.each([['free', 'Free'], ['pro', 'Pro'], ['legend', 'Legend']])('marks the plan a %s person has as theirs, and no other', (tier) => {
    as(tier);
    const utils = render(<PaywallScreen />);
    for (const other of ['free', 'pro', 'legend']) {
      expect(!!utils.queryByTestId(`plan-${other}-current`)).toBe(other === tier);
    }
  });

  it('treats a plan that has ended as Free', () => {
    act(() => { useEntitlementStore.setState({ plan: { ...plan('pro'), status: 'expired' }, isLoaded: true }); });
    const utils = render(<PaywallScreen />);
    expect(utils.queryByTestId('plan-free-current')).toBeTruthy();
    expect(utils.queryByTestId('plan-pro-current')).toBeNull();
  });
});

describe('the upgrade buttons', () => {
  it('are on the plans above the person\'s own, and nowhere else', () => {
    const has = (utils) => ['free', 'pro', 'legend'].filter((t) => utils.queryByTestId(`plan-${t}-buy`));
    as('free');
    expect(has(render(<PaywallScreen />))).toEqual(['pro', 'legend']);
    as('pro');
    expect(has(render(<PaywallScreen />))).toEqual(['legend']);
    as('legend');
    expect(has(render(<PaywallScreen />))).toEqual([]);
  });

  it('say "Coming soon", are switched off, and buy nothing while subscriptions are not open', () => {
    const utils = render(<PaywallScreen />);
    const button = utils.getByTestId('plan-pro-buy');
    expect(textIn(utils, 'plan-pro-buy')).toEqual(['Coming soon']);
    expect(button.props.accessibilityState.disabled).toBe(true);
    fireEvent.press(button);
    expect(global.__purchasePlan).not.toHaveBeenCalled();
  });

  it('explains that subscriptions are not open yet', () => {
    expect(render(<PaywallScreen />).getByTestId('paywall-note')).toBeTruthy();
  });

  describe('once subscriptions are open', () => {
    beforeEach(() => { global.__purchasesOn = true; });

    it('say which plan they buy, drop the note, and buy that plan when pressed', async () => {
      const utils = render(<PaywallScreen />);
      expect(textIn(utils, 'plan-pro-buy')).toEqual(['Upgrade to Pro']);
      expect(textIn(utils, 'plan-legend-buy')).toEqual(['Upgrade to Legend']);
      expect(utils.queryByTestId('paywall-note')).toBeNull();
      fireEvent.press(utils.getByTestId('plan-legend-buy'));
      await settle();
      expect(global.__purchasePlan).toHaveBeenCalledTimes(1);
      expect(global.__purchasePlan).toHaveBeenCalledWith('legend');
      expect(utils.queryByTestId('paywall-error')).toBeNull();
    });

    it('show why a purchase did not go through', async () => {
      global.__purchasePlan.mockResolvedValue({ ok: false, error: 'Payment was declined.' });
      const utils = render(<PaywallScreen />);
      fireEvent.press(utils.getByTestId('plan-pro-buy'));
      await settle();
      expect(textIn(utils, 'paywall-error')).toEqual(['Payment was declined.']);
    });

    it('say so plainly when the purchase fails without a reason, or breaks', async () => {
      global.__purchasePlan.mockResolvedValue({ ok: false });
      const utils = render(<PaywallScreen />);
      fireEvent.press(utils.getByTestId('plan-pro-buy'));
      await settle();
      expect(textIn(utils, 'paywall-error')).toEqual(['That did not go through.']);
      global.__purchasePlan.mockRejectedValue(new Error('boom'));
      fireEvent.press(utils.getByTestId('plan-pro-buy'));
      await settle();
      expect(textIn(utils, 'paywall-error')).toEqual(['That did not go through.']);
    });

    it('buy only once while a purchase is under way, and show it is working', async () => {
      let finish;
      global.__purchasePlan.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
      const utils = render(<PaywallScreen />);
      fireEvent.press(utils.getByTestId('plan-pro-buy'));
      fireEvent.press(utils.getByTestId('plan-pro-buy'));
      fireEvent.press(utils.getByTestId('plan-legend-buy'));
      await settle();
      expect(global.__purchasePlan).toHaveBeenCalledTimes(1);
      expect(textIn(utils, 'plan-pro-buy')).toEqual(['One moment...']);
      expect(utils.getByTestId('plan-legend-buy').props.accessibilityState.disabled).toBe(true);
      expect(textIn(utils, 'plan-legend-buy')).toEqual(['Upgrade to Legend']);
      await act(async () => { finish({ ok: true }); });
      expect(textIn(utils, 'plan-pro-buy')).toEqual(['Upgrade to Pro']);
    });

    it('buy only once even when a second press gets past the switched-off button', async () => {
      global.__purchasePlan.mockImplementation(() => new Promise(() => {}));
      const utils = render(<PaywallScreen />);
      act(() => { pressableOf(utils, 'plan-pro-buy').props.onPress(); });
      act(() => { pressableOf(utils, 'plan-legend-buy').props.onPress(); });
      await settle();
      expect(global.__purchasePlan).toHaveBeenCalledTimes(1);
      expect(global.__purchasePlan).toHaveBeenCalledWith('pro');
    });

    it('read the error out as an alert', async () => {
      global.__purchasePlan.mockResolvedValue({ ok: false, error: 'Payment was declined.' });
      const utils = render(<PaywallScreen />);
      fireEvent.press(utils.getByTestId('plan-pro-buy'));
      await settle();
      expect(utils.getByTestId('paywall-error').props.accessibilityRole).toBe('alert');
    });

    it('clear the old error when the person tries again', async () => {
      global.__purchasePlan.mockResolvedValueOnce({ ok: false, error: 'Payment was declined.' });
      const utils = render(<PaywallScreen />);
      fireEvent.press(utils.getByTestId('plan-pro-buy'));
      await settle();
      expect(utils.queryByTestId('paywall-error')).toBeTruthy();
      fireEvent.press(utils.getByTestId('plan-pro-buy'));
      await settle();
      expect(utils.queryByTestId('paywall-error')).toBeNull();
    });
  });
});

describe('the message packs', () => {
  const PACKS = ['messages_25', 'messages_100', 'messages_250'];
  const MEMBER_PACKS = PACKS.map((id) => `${id}_member`);
  // Where a part of the screen comes, top to bottom: its place in the whole tree written out.
  const placeOf = (utils, testID) => JSON.stringify(utils.toJSON()).indexOf(`"testID":"${testID}"`);

  it('are listed under the plans, one row for each, with its size', () => {
    const utils = render(<PaywallScreen />);
    expect(textIn(utils, 'message-packs')).toEqual(expect.arrayContaining(['More messages']));
    expect(textIn(utils, 'pack-messages_25')).toEqual(expect.arrayContaining(['25 messages']));
    expect(textIn(utils, 'pack-messages_100')).toEqual(expect.arrayContaining(['100 messages']));
    expect(textIn(utils, 'pack-messages_250')).toEqual(expect.arrayContaining(['250 messages']));
    expect(placeOf(utils, 'message-packs')).toBeGreaterThan(placeOf(utils, 'plan-legend'));
  });

  it('say what a pack is to a Pro person: used only after the month\'s own run out, never expire, every plan', () => {
    as('pro');
    const text = textIn(render(<PaywallScreen />), 'message-packs').join(' ');
    expect(text).toMatch(/only after your plan's messages for the month run out/);
    expect(text).toMatch(/never expire/);
    expect(text).toMatch(/every plan/);
  });

  it('tell a free person that Free includes no messages, so a pack is how to start', () => {
    const utils = render(<PaywallScreen />);
    expect(textIn(utils, 'message-packs-intro')).toEqual([packsIntroFor('free')]);
    expect(textIn(utils, 'message-packs-intro')[0]).toMatch(/Free does not include AI messages/);
  });

  it('show Legend the member-price packs, their own products, and everyone else the standard ones', () => {
    as('legend');
    const legend = render(<PaywallScreen />);
    MEMBER_PACKS.forEach((id) => expect(legend.queryByTestId(`pack-${id}`)).toBeTruthy());
    PACKS.forEach((id) => expect(legend.queryByTestId(`pack-${id}`)).toBeNull());
    expect(textIn(legend, 'message-packs-intro')).toEqual([packsIntroFor('legend')]);
    expect(textIn(legend, 'message-packs-intro')[0]).toMatch(/member price/);
    legend.unmount();
    for (const tier of ['free', 'pro']) {
      as(tier);
      const other = render(<PaywallScreen />);
      PACKS.forEach((id) => expect(other.queryByTestId(`pack-${id}`)).toBeTruthy());
      MEMBER_PACKS.forEach((id) => expect(other.queryByTestId(`pack-${id}`)).toBeNull());
      other.unmount();
    }
  });

  it('show no price, since the store gives it in the person\'s own currency', () => {
    expect(textIn(render(<PaywallScreen />), 'message-packs').join(' ')).not.toMatch(/[$€£]|\d\.\d\d|USD/);
  });

  it('come first when the person came from "Get more messages", and otherwise last', () => {
    global.__params = { section: 'messages' };
    const first = render(<PaywallScreen />);
    expect(placeOf(first, 'message-packs')).toBeGreaterThan(-1);
    expect(placeOf(first, 'message-packs')).toBeLessThan(placeOf(first, 'plan-free'));
    for (const params of [{}, { section: 'plans' }, { section: ['messages'] }, { section: 7 }]) {
      global.__params = params;
      const after = render(<PaywallScreen />);
      expect(placeOf(after, 'message-packs')).toBeGreaterThan(placeOf(after, 'plan-legend'));
    }
  });

  it('are shown on every plan, Legend too, who has no higher plan to go to', () => {
    for (const tier of ['free', 'pro', 'legend']) {
      as(tier);
      expect(render(<PaywallScreen />).queryByTestId('message-packs')).toBeTruthy();
    }
  });

  it('show the bonus messages the person has left, and nothing when there are none', () => {
    expect(render(<PaywallScreen />).queryByTestId('message-packs-left')).toBeNull();
    act(() => { usePremiumStore.setState({ aiMessages: 12 }); });
    expect(textIn(render(<PaywallScreen />), 'message-packs-left')).toEqual(['12 bonus AI messages left']);
    act(() => { usePremiumStore.setState({ aiMessages: 1 }); });
    expect(textIn(render(<PaywallScreen />), 'message-packs-left')).toEqual(['1 bonus AI message left']);
  });

  it('say "Coming soon", are switched off, and buy nothing while packs are not open', () => {
    const utils = render(<PaywallScreen />);
    PACKS.forEach((id) => {
      expect(textIn(utils, `pack-${id}-buy`)).toEqual(['Coming soon']);
      expect(utils.getByTestId(`pack-${id}-buy`).props.accessibilityState.disabled).toBe(true);
      fireEvent.press(utils.getByTestId(`pack-${id}-buy`));
    });
    expect(global.__purchasePack).not.toHaveBeenCalled();
    expect(textIn(utils, 'message-packs-note')).toEqual(['Message packs are not open yet.']);
  });

  it('open on their own, without the plans, and the plans without the packs', () => {
    global.__packsOn = true;
    const packsOnly = render(<PaywallScreen />);
    expect(textIn(packsOnly, 'pack-messages_25-buy')).toEqual(['Add']);
    expect(textIn(packsOnly, 'plan-pro-buy')).toEqual(['Coming soon']);
    global.__packsOn = false;
    global.__purchasesOn = true;
    const plansOnly = render(<PaywallScreen />);
    expect(textIn(plansOnly, 'plan-pro-buy')).toEqual(['Upgrade to Pro']);
    expect(textIn(plansOnly, 'pack-messages_25-buy')).toEqual(['Coming soon']);
  });

  describe('once packs are open', () => {
    beforeEach(() => { global.__packsOn = true; });

    it('buy the member-price product when a Legend person presses a pack', async () => {
      as('legend');
      const utils = render(<PaywallScreen />);
      MEMBER_PACKS.forEach((id) => expect(textIn(utils, `pack-${id}-buy`)).toEqual(['Add']));
      fireEvent.press(utils.getByTestId('pack-messages_250_member-buy'));
      await act(async () => {});
      expect(global.__purchasePack).toHaveBeenCalledTimes(1);
      expect(global.__purchasePack).toHaveBeenCalledWith('messages_250_member');
    });

    it('say "Add", drop the note, and buy the pack that is pressed', async () => {
      const utils = render(<PaywallScreen />);
      PACKS.forEach((id) => expect(textIn(utils, `pack-${id}-buy`)).toEqual(['Add']));
      expect(utils.queryByTestId('message-packs-note')).toBeNull();
      fireEvent.press(utils.getByTestId('pack-messages_100-buy'));
      await settle();
      expect(global.__purchasePack).toHaveBeenCalledTimes(1);
      expect(global.__purchasePack).toHaveBeenCalledWith('messages_100');
      expect(global.__purchasePlan).not.toHaveBeenCalled();
      expect(utils.queryByTestId('paywall-error')).toBeNull();
    });

    it('show why a purchase did not go through, and say so plainly when it breaks', async () => {
      global.__purchasePack.mockResolvedValueOnce({ ok: false, error: 'Payment was declined.' });
      const utils = render(<PaywallScreen />);
      fireEvent.press(utils.getByTestId('pack-messages_25-buy'));
      await settle();
      expect(textIn(utils, 'paywall-error')).toEqual(['Payment was declined.']);
      global.__purchasePack.mockRejectedValueOnce(new Error('boom'));
      fireEvent.press(utils.getByTestId('pack-messages_25-buy'));
      await settle();
      expect(textIn(utils, 'paywall-error')).toEqual(['That did not go through.']);
    });

    it('buy one thing at a time, a pack or a plan, and show which one is working', async () => {
      global.__purchasesOn = true;
      let finish;
      global.__purchasePack.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
      const utils = render(<PaywallScreen />);
      fireEvent.press(utils.getByTestId('pack-messages_25-buy'));
      await settle();
      expect(textIn(utils, 'pack-messages_25-buy')).toEqual(['One moment...']);
      expect(textIn(utils, 'pack-messages_100-buy')).toEqual(['Add']);
      expect(utils.getByTestId('pack-messages_100-buy').props.accessibilityState.disabled).toBe(true);
      expect(utils.getByTestId('plan-pro-buy').props.accessibilityState.disabled).toBe(true);
      act(() => { pressableOf(utils, 'pack-messages_100-buy').props.onPress(); });
      act(() => { pressableOf(utils, 'plan-pro-buy').props.onPress(); });
      await settle();
      expect(global.__purchasePack).toHaveBeenCalledTimes(1);
      expect(global.__purchasePlan).not.toHaveBeenCalled();
      await act(async () => { finish({ ok: true }); });
      expect(textIn(utils, 'pack-messages_25-buy')).toEqual(['Add']);
    });

    it('are not bought while a plan is being bought', async () => {
      global.__purchasesOn = true;
      global.__purchasePlan.mockImplementation(() => new Promise(() => {}));
      const utils = render(<PaywallScreen />);
      fireEvent.press(utils.getByTestId('plan-pro-buy'));
      await settle();
      expect(utils.getByTestId('pack-messages_25-buy').props.accessibilityState.disabled).toBe(true);
      act(() => { pressableOf(utils, 'pack-messages_25-buy').props.onPress(); });
      await settle();
      expect(global.__purchasePack).not.toHaveBeenCalled();
    });
  });
});

describe('the feature the person was turned away from', () => {
  it('is named, with the plan it is part of, at the top', () => {
    global.__params = { feature: 'analytics' };
    expect(textIn(render(<PaywallScreen />), 'paywall-wanted')).toEqual(['Analytics is part of Pro.']);
    global.__params = { feature: 'bodyScan' };
    expect(textIn(render(<PaywallScreen />), 'paywall-wanted')).toEqual(['Body scan and 3D body is part of Pro.']);
  });

  it('is left out when the person already has it, or it is not a feature, or none was named', () => {
    as('pro');
    global.__params = { feature: 'analytics' };
    expect(render(<PaywallScreen />).queryByTestId('paywall-wanted')).toBeNull();
    as('free');
    global.__params = { feature: 'nonsense' };
    expect(render(<PaywallScreen />).queryByTestId('paywall-wanted')).toBeNull();
    global.__params = {};
    expect(render(<PaywallScreen />).queryByTestId('paywall-wanted')).toBeNull();
    global.__params = { feature: ['analytics'] };
    expect(render(<PaywallScreen />).queryByTestId('paywall-wanted')).toBeNull();
  });
});

describe('the header', () => {
  it('is titled Plans, with a labelled back arrow', () => {
    const utils = render(<PaywallScreen />);
    expect(utils.getByText('Plans')).toBeTruthy();
    expect(utils.getByLabelText('Go back')).toBeTruthy();
  });
});

describe('going back', () => {
  it('goes back when there is somewhere to go', () => {
    fireEvent.press(render(<PaywallScreen />).getByTestId('paywall-back'));
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('opens Settings when there is not', () => {
    router.canGoBack.mockReturnValue(false);
    fireEvent.press(render(<PaywallScreen />).getByTestId('paywall-back'));
    expect(router.replace).toHaveBeenCalledWith('/profile/settings');
  });
});

describe('the paywall_viewed analytics event', () => {
  it('is sent once when the plans open on their own, with no feature', () => {
    render(<PaywallScreen />);
    expect(global.__logPaywallViewed).toHaveBeenCalledTimes(1);
    expect(global.__logPaywallViewed).toHaveBeenCalledWith(undefined);
  });

  it('is sent once when a feature sent the person here, naming that feature', () => {
    global.__params = { feature: 'analytics' };
    render(<PaywallScreen />);
    expect(global.__logPaywallViewed).toHaveBeenCalledTimes(1);
    expect(global.__logPaywallViewed).toHaveBeenCalledWith('analytics');
  });

  it('does not send what is not a feature of the app', () => {
    global.__params = { feature: 'nonsense typed by somebody' };
    render(<PaywallScreen />);
    expect(global.__logPaywallViewed).toHaveBeenCalledTimes(1);
    expect(global.__logPaywallViewed).toHaveBeenCalledWith(undefined);
  });

  it('is not sent again when the screen redraws (the plan changes, a button is tapped)', async () => {
    global.__params = { feature: 'bodyScan' };
    const utils = render(<PaywallScreen />);
    as('pro');
    utils.rerender(<PaywallScreen />);
    as('legend');
    await settle();
    expect(global.__logPaywallViewed).toHaveBeenCalledTimes(1);
  });
});

describe('Zown Coins', () => {
  const COIN_PACK_IDS = ['messages_25', 'messages_100', 'messages_250'];
  const placeOf = (utils, testID) => JSON.stringify(utils.toJSON()).indexOf(`"testID":"${testID}"`);
  const disabled = (utils, testID) => utils.getByTestId(testID).props.accessibilityState.disabled;
  let alert;
  beforeEach(() => { alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined); });
  afterEach(() => alert.mockRestore());

  it('have a section of their own under the message packs, on every plan', () => {
    for (const tier of ['free', 'pro', 'legend']) {
      as(tier);
      const utils = render(<PaywallScreen />);
      expect(utils.getByTestId('coin-packs')).toBeTruthy();
      expect(placeOf(utils, 'coin-packs')).toBeGreaterThan(placeOf(utils, 'message-packs'));
      expect(textIn(utils, 'coin-packs')).toEqual(expect.arrayContaining(['Zown Coins']));
    }
  });

  it('come straight after the packs when the person came from "Get more messages"', () => {
    global.__params = { section: 'messages' };
    const utils = render(<PaywallScreen />);
    expect(placeOf(utils, 'coin-packs')).toBeGreaterThan(placeOf(utils, 'message-packs'));
    expect(placeOf(utils, 'coin-packs')).toBeLessThan(placeOf(utils, 'plan-free'));
  });

  it('say how they are earned and what they buy, and write no price', () => {
    const text = textIn(render(<PaywallScreen />), 'coin-packs').join(' ');
    expect(textIn(render(<PaywallScreen />), 'coin-packs-intro')[0]).toMatch(/Battle Pass/);
    expect(text).not.toMatch(/[$€£]|\d\.\d\d|USD/);
  });

  it('show how many coins the person has, from what the phone follows', () => {
    expect(textIn(render(<PaywallScreen />), 'coin-balance')).toEqual(['You have 0 Zown Coins']);
    act(() => { usePremiumStore.setState({ coins: 1 }); });
    expect(textIn(render(<PaywallScreen />), 'coin-balance')).toEqual(['You have 1 Zown Coin']);
    act(() => { usePremiumStore.setState({ coins: 12 }); });
    expect(textIn(render(<PaywallScreen />), 'coin-balance')).toEqual(['You have 12 Zown Coins']);
  });

  it('list the three packs with what each costs, the same sizes on every plan (Legend\'s member packs are for the store only)', () => {
    as('legend');
    const utils = render(<PaywallScreen />);
    expect(COIN_PACK_IDS.map((id) => textIn(utils, `coin-pack-${id}`))).toEqual([
      ['25 messages', 'Use 3 coins'], ['100 messages', 'Use 10 coins'], ['250 messages', 'Use 20 coins'],
    ]);
    expect(utils.queryByTestId('coin-pack-messages_25_member')).toBeNull();
  });

  it('switch off a pack the person cannot afford yet, and switch on the ones they can', () => {
    act(() => { usePremiumStore.setState({ coins: 10 }); });
    const utils = render(<PaywallScreen />);
    expect(disabled(utils, 'coin-pack-messages_25-use')).toBe(false);
    expect(disabled(utils, 'coin-pack-messages_100-use')).toBe(false);
    expect(disabled(utils, 'coin-pack-messages_250-use')).toBe(true);
    act(() => { usePremiumStore.setState({ coins: 2 }); });
    const poor = render(<PaywallScreen />);
    COIN_PACK_IDS.forEach((id) => expect(disabled(poor, `coin-pack-${id}-use`)).toBe(true));
  });

  it('ask the server to swap the pack that was pressed, and say what it gave', async () => {
    act(() => { usePremiumStore.setState({ coins: 10 }); });
    const utils = render(<PaywallScreen />);
    fireEvent.press(utils.getByTestId('coin-pack-messages_100-use'));
    await settle();
    expect(global.__call).toHaveBeenCalledTimes(1);
    expect(global.__call).toHaveBeenCalledWith('redeemCoins', { packId: 'messages_100' });
    expect(alert).toHaveBeenCalledWith('Messages Added', "100 bonus AI messages are added for 10 Zown Coins. They are used when your plan's messages for the month run out.");
  });

  it('work while the store packs are not open, and do not touch the store', async () => {
    global.__packsOn = false;
    act(() => { usePremiumStore.setState({ coins: 3 }); });
    const utils = render(<PaywallScreen />);
    expect(textIn(utils, 'pack-messages_25-buy')).toEqual(['Coming soon']);
    fireEvent.press(utils.getByTestId('coin-pack-messages_25-use'));
    await settle();
    expect(global.__call).toHaveBeenCalledWith('redeemCoins', { packId: 'messages_25' });
    expect(global.__purchasePack).not.toHaveBeenCalled();
  });

  it('say so when the server says there are not enough coins, and when the swap could not be made', async () => {
    act(() => { usePremiumStore.setState({ coins: 3 }); });
    global.__call = jest.fn(async () => ({ status: 'not-enough', coins: 1 }));
    const utils = render(<PaywallScreen />);
    fireEvent.press(utils.getByTestId('coin-pack-messages_25-use'));
    await settle();
    expect(alert).toHaveBeenLastCalledWith('Not Enough Coins', '25 messages cost 3 Zown Coins. Claim more Battle Pass tiers to earn them.');
    global.__call = jest.fn(async () => { throw new Error('offline'); });
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    fireEvent.press(utils.getByTestId('coin-pack-messages_25-use'));
    await settle();
    expect(alert).toHaveBeenLastCalledWith('Could Not Swap', 'The coins could not be swapped. Check your connection and try again.');
    warn.mockRestore();
  });

  it('switch every pack off, and say One moment on the one being swapped, until the server answers', async () => {
    act(() => { usePremiumStore.setState({ coins: 30 }); });
    let release;
    global.__call = jest.fn(() => new Promise((resolve) => { release = resolve; }));
    const utils = render(<PaywallScreen />);
    fireEvent.press(utils.getByTestId('coin-pack-messages_25-use'));
    await settle();
    expect(textIn(utils, 'coin-pack-messages_25-use')).toEqual(['One moment...']);
    COIN_PACK_IDS.forEach((id) => expect(disabled(utils, `coin-pack-${id}-use`)).toBe(true));
    fireEvent.press(utils.getByTestId('coin-pack-messages_100-use'));
    expect(global.__call).toHaveBeenCalledTimes(1);
    await act(async () => { release({ status: 'redeemed' }); });
    expect(textIn(utils, 'coin-pack-messages_25-use')).toEqual(['Use 3 coins']);
    expect(disabled(utils, 'coin-pack-messages_25-use')).toBe(false);
  });

  it('follow the server: the balance and the buttons change when the coins are spent', () => {
    act(() => { usePremiumStore.setState({ coins: 3 }); });
    const utils = render(<PaywallScreen />);
    expect(disabled(utils, 'coin-pack-messages_25-use')).toBe(false);
    act(() => { usePremiumStore.getState().applyServerRewards({ coins: 0, aiMessages: 25 }); });
    expect(textIn(utils, 'coin-balance')).toEqual(['You have 0 Zown Coins']);
    expect(disabled(utils, 'coin-pack-messages_25-use')).toBe(true);
    expect(textIn(utils, 'message-packs-left')).toEqual(['25 bonus AI messages left']);
  });
});
