import { planRedirect, upgradeFromError } from '../lib/upgradePrompt';

const limitError = (details, code = 'functions/resource-exhausted') => Object.assign(new Error('limit'), { code, details: { reason: 'ai_limit', ...details } });
const planError = (details, code = 'functions/permission-denied') => Object.assign(new Error('plan'), { code, details: { reason: 'plan_required', ...details } });

describe('a monthly AI limit', () => {
  it('tells a free person they have none left, and offers a pack or what Pro gives', () => {
    expect(upgradeFromError(limitError({ bucket: 'coach', limit: 0, tier: 'free' }))).toEqual({
      kind: 'ai_limit',
      message: 'You have no AI messages left. Add a message pack, or upgrade to Pro for 300 a month.',
      needs: 'pro',
    });
  });

  it('offers Legend, a pack, and when they come back to a Pro person who has used them all', () => {
    expect(upgradeFromError(limitError({ bucket: 'coach', limit: 300, tier: 'pro' }))).toEqual({
      kind: 'ai_limit',
      message: 'You have used all 300 of this month\'s AI messages. Upgrade to Legend for 750 a month, add a message pack, or they come back on the 1st.',
      needs: 'legend',
    });
  });

  it('offers a Legend person a pack, since there is no higher plan, and tells them when they come back', () => {
    expect(upgradeFromError(limitError({ bucket: 'coach', limit: 750, tier: 'legend' }))).toEqual({
      kind: 'ai_limit',
      message: 'You have used all 750 of this month\'s AI messages. Add a message pack, or they come back on the 1st.',
      needs: null,
    });
  });

  it('speaks of the Coach and the other helpers alike, since they share one allowance', () => {
    const coach = upgradeFromError(limitError({ bucket: 'coach', limit: 300, tier: 'pro' }));
    const assist = upgradeFromError(limitError({ bucket: 'assist', limit: 300, tier: 'pro' }));
    expect(assist).toEqual(coach);
    expect(upgradeFromError(limitError({ bucket: 'assist', limit: 0, tier: 'free' })).message).toContain('You have no AI messages left.');
  });

  it('names the Health screen\'s own comments as daily insights, counted by the day', () => {
    const prompt = upgradeFromError(limitError({ bucket: 'insight', limit: 3, tier: 'free' }));
    expect(prompt.message).toBe('You have used your 3 free daily insights for today. Upgrade to Pro for 8 a day, or they come back at midnight Eastern.');
    expect(upgradeFromError(limitError({ bucket: 'insight', limit: 15, tier: 'legend' }))).toEqual({
      kind: 'ai_limit', message: 'You have used all 15 of today\'s daily insights. They come back at midnight Eastern.', needs: null,
    });
  });

  it('works whether or not the error code has the functions/ prefix the app\'s Firebase adds', () => {
    expect(upgradeFromError(limitError({ bucket: 'coach', limit: 0, tier: 'free' }, 'resource-exhausted')).kind).toBe('ai_limit');
  });

  it('falls back to the Coach and the free plan, and to the plan\'s own number, for details it cannot read', () => {
    const prompt = upgradeFromError(limitError({ bucket: 'nonsense', tier: 'platinum' }));
    expect(prompt.message).toBe('You have no AI messages left. Add a message pack, or upgrade to Pro for 300 a month.');
    expect(upgradeFromError(limitError({ bucket: 'coach', limit: 'five', tier: 'pro' })).message).toContain('all 300 of');
  });
});

describe('a feature on a higher plan', () => {
  it('says which feature and which plan', () => {
    expect(upgradeFromError(planError({ feature: 'aiWorkoutPlan', needs: 'pro', tier: 'free' }))).toEqual({
      kind: 'plan_required', message: 'AI workout plans is part of Pro. Upgrade to unlock it.', needs: 'pro', feature: 'aiWorkoutPlan',
    });
    expect(upgradeFromError(planError({ feature: 'bodyScan', needs: 'pro', tier: 'free' }))).toEqual({
      kind: 'plan_required', message: 'Body scan and 3D body is part of Pro. Upgrade to unlock it.', needs: 'pro', feature: 'bodyScan',
    });
    // No feature needs Legend today; the message is still right if one is ever moved up.
    expect(upgradeFromError(planError({ feature: 'analytics', needs: 'legend', tier: 'pro' }))).toEqual({
      kind: 'plan_required', message: 'Analytics is part of Legend. Upgrade to unlock it.', needs: 'legend', feature: 'analytics',
    });
  });

  it('offers Pro, and speaks of this feature, when the details do not say', () => {
    expect(upgradeFromError(planError({ feature: 'nothing', needs: 'platinum' }))).toEqual({
      kind: 'plan_required', message: 'This feature is part of Pro. Upgrade to unlock it.', needs: 'pro', feature: null,
    });
    expect(upgradeFromError(planError({}))).toMatchObject({ needs: 'pro', feature: null });
  });
});

describe('any other error', () => {
  it('is not an upgrade prompt, so the screen shows it the way it always did', () => {
    expect(upgradeFromError(new Error('network'))).toBeNull();
    expect(upgradeFromError(Object.assign(new Error('x'), { code: 'functions/unavailable' }))).toBeNull();
    expect(upgradeFromError(Object.assign(new Error('x'), { code: 'functions/internal', details: { reason: 'ai_limit' } }))).toBeNull();
    expect(upgradeFromError(Object.assign(new Error('x'), { code: 'functions/permission-denied', details: { reason: 'something_else' } }))).toBeNull();
    expect(upgradeFromError(Object.assign(new Error('x'), { code: 'functions/resource-exhausted', details: { reason: 'plan_required' } }))).toBeNull();
  });

  it('is not one when there are no details, or the error is not an error at all', () => {
    expect(upgradeFromError(Object.assign(new Error('x'), { code: 'functions/resource-exhausted' }))).toBeNull();
    expect(upgradeFromError(Object.assign(new Error('x'), { code: 'functions/resource-exhausted', details: 'text' }))).toBeNull();
    for (const bad of [null, undefined, 'limit', 7, {}]) expect(upgradeFromError(bad)).toBeNull();
  });
});

describe('planRedirect: where to send a person turned away from a feature', () => {
  it('is the plans screen, with the feature they wanted', () => {
    expect(planRedirect(planError({ feature: 'aiWorkoutPlan', needs: 'pro', tier: 'free' }))).toEqual({ pathname: '/paywall', params: { feature: 'aiWorkoutPlan' } });
  });

  it('is the plans screen with no feature when the server did not say which', () => {
    expect(planRedirect(planError({ needs: 'pro' }))).toEqual({ pathname: '/paywall', params: {} });
    expect(planRedirect(planError({ feature: 'nothing' }))).toEqual({ pathname: '/paywall', params: {} });
  });

  it('is nothing for an AI limit, which the screen words itself, or for any other error', () => {
    expect(planRedirect(limitError({ bucket: 'coach', limit: 300, tier: 'pro' }))).toBeNull();
    expect(planRedirect(new Error('network'))).toBeNull();
    expect(planRedirect(null)).toBeNull();
  });
});
