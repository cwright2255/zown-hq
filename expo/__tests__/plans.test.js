import { PLAN_TAGLINES, planCards, planFeatures } from '../lib/plans';
import { AI_MONTHLY_LIMITS, FEATURES, FEATURE_NAMES, TIERS } from '../lib/entitlements';

describe('what each plan lists', () => {
  it('starts Free with what it does, and says plainly that it includes no AI messages and packs are how to get them', () => {
    expect(planFeatures('free')).toEqual([
      'Log workouts, runs, hikes and meals',
      'Calendar, friends and leaderboards',
      'No AI messages included: add a message pack when you want them',
    ]);
  });

  it('gives Pro everything in Free, its own messages, and what it unlocks', () => {
    expect(planFeatures('pro')).toEqual([
      'Everything in Free', '300 AI messages a month', 'AI workout plans', 'Analytics', 'Meal photo scan', 'Recipe import', 'Wearable sync', 'Body scan and 3D body',
    ]);
  });

  it('gives Legend everything in Pro, its own messages and the member price on packs, and no feature of its own that Pro lacks', () => {
    expect(planFeatures('legend')).toEqual(['Everything in Pro', '750 AI messages a month', 'Message packs at a member price']);
  });

  it('is built from the rules, so every locked feature is listed once, under the plan that needs it', () => {
    for (const feature of Object.keys(FEATURES)) {
      const listedUnder = TIERS.filter((tier) => planFeatures(tier).includes(FEATURE_NAMES[feature]));
      expect(listedUnder).toEqual([FEATURES[feature]]);
    }
  });

  it('quotes the monthly allowance the server enforces, and none for a plan that has none', () => {
    for (const tier of TIERS.filter((t) => AI_MONTHLY_LIMITS[t] > 0)) expect(planFeatures(tier)).toContain(`${AI_MONTHLY_LIMITS[tier]} AI messages a month`);
    expect(AI_MONTHLY_LIMITS.free).toBe(0);
    expect(planFeatures('free').join(' ')).not.toMatch(/\d+ AI messages/);
  });

  it('gives the member price on packs to Legend only', () => {
    expect(planFeatures('legend')).toContain('Message packs at a member price');
    expect(planFeatures('pro')).not.toContain('Message packs at a member price');
    expect(planFeatures('free')).not.toContain('Message packs at a member price');
  });

  it('never promises something that is not enforced: offline trails, AI meal plans and AI challenges are not listed', () => {
    const all = TIERS.flatMap(planFeatures).join(' | ').toLowerCase();
    for (const word of ['offline', 'meal plan', 'challenge', 'unlimited']) expect(all).not.toContain(word);
  });
});

describe('the plan cards', () => {
  it('are Free, Pro and Legend in that order, each with a name, a line about it and its list', () => {
    expect(planCards().map((c) => [c.tier, c.name])).toEqual([['free', 'Free'], ['pro', 'Pro'], ['legend', 'Legend']]);
    for (const card of planCards()) {
      expect(card.tagline).toBe(PLAN_TAGLINES[card.tier]);
      expect(card.tagline.length).toBeGreaterThan(0);
      expect(card.features).toEqual(planFeatures(card.tier));
    }
  });
});
