import { act, renderHook } from '@testing-library/react-native';

import { useParkFeatures } from '../hooks/useParkFeatures';
import { emptyPark, parkBox } from '../lib/parkMap';

jest.mock('../services/hikingService', () => ({ fetchParkFeatures: jest.fn() }));
const Service = require('../services/hikingService');

const VIEW = { south: 40.0, west: -74.8, north: 40.01, east: -74.79 };
const NEXT_DOOR = { south: 40.03, west: -74.8, north: 40.04, east: -74.79 }; // not inside what VIEW asked for
const INSIDE = { south: 40.002, west: -74.798, north: 40.008, east: -74.792 };
const park = (box, extra = {}) => ({ ...emptyPark(box), places: [{ k: 'parking', lat: 40.001, lon: -74.8, name: '' }], ...extra });
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

let warn;
beforeEach(() => {
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  Service.fetchParkFeatures.mockReset();
  Service.fetchParkFeatures.mockImplementation(async (box) => park(box));
});
afterEach(() => warn.mockRestore());

describe('useParkFeatures', () => {
  it('waits while there is nothing to cover', async () => {
    const { result } = renderHook(() => useParkFeatures(null));
    await flush();
    expect(result.current).toEqual({ park: null, status: 'idle', details: '' });
    expect(Service.fetchParkFeatures).not.toHaveBeenCalled();
  });

  it('asks for the ground in view, with some room round it, and gives what comes back', async () => {
    const { result } = renderHook(() => useParkFeatures(VIEW));
    expect(result.current.status).toBe('loading');
    await flush();
    expect(Service.fetchParkFeatures).toHaveBeenCalledTimes(1);
    expect(Service.fetchParkFeatures).toHaveBeenCalledWith(parkBox(VIEW), { fresh: false });
    expect(result.current.status).toBe('done');
    expect(result.current.park.box).toEqual(parkBox(VIEW));
    expect(result.current.park.places).toHaveLength(1);
  });

  it('asks again only when the view moves out of what it has', async () => {
    const { result, rerender } = renderHook(({ view }) => useParkFeatures(view), { initialProps: { view: VIEW } });
    await flush();
    rerender({ view: INSIDE });
    await flush();
    expect(Service.fetchParkFeatures).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('done');
    rerender({ view: NEXT_DOOR });
    expect(result.current.status).toBe('loading');
    await flush();
    expect(Service.fetchParkFeatures).toHaveBeenCalledTimes(2);
    expect(result.current.park.box).toEqual(parkBox(NEXT_DOOR));
  });

  it('keeps what it has while the next area is asked for', async () => {
    const { result, rerender } = renderHook(({ view }) => useParkFeatures(view), { initialProps: { view: VIEW } });
    await flush();
    const first = result.current.park;
    Service.fetchParkFeatures.mockImplementation(() => new Promise(() => {}));
    rerender({ view: NEXT_DOOR });
    expect(result.current.status).toBe('loading');
    expect(result.current.park).toBe(first);
  });

  it('leaves out the answer of a question that is no longer the one asked', async () => {
    let answerFirst;
    Service.fetchParkFeatures.mockImplementationOnce((box) => new Promise((resolve) => { answerFirst = () => resolve(park(box, { places: [] })); }));
    const { result, rerender } = renderHook(({ view }) => useParkFeatures(view), { initialProps: { view: VIEW } });
    rerender({ view: NEXT_DOOR });
    await flush();
    expect(result.current.park.box).toEqual(parkBox(NEXT_DOOR));
    await act(async () => { answerFirst(); });
    expect(result.current.park.box).toEqual(parkBox(NEXT_DOOR)); // the late answer for the first area did not replace it
  });

  it('says it has nothing to ask for when the ground is too wide, and shows no details', async () => {
    const { result } = renderHook(() => useParkFeatures({ south: 39, west: -75, north: 40, east: -74 }));
    await flush();
    expect(result.current).toEqual({ park: null, status: 'skipped', details: '' });
    expect(Service.fetchParkFeatures).not.toHaveBeenCalled();
  });

  it('drops the details when the view grows too wide, so they are not drawn with holes', async () => {
    const { result, rerender } = renderHook(({ view }) => useParkFeatures(view), { initialProps: { view: VIEW } });
    await flush();
    expect(result.current.park).not.toBeNull();
    rerender({ view: { south: 39, west: -75, north: 40, east: -74 } });
    expect(result.current.status).toBe('skipped');
    expect(result.current.park).toBeNull();
  });

  it('uses the details kept on the phone when they cover the view, and asks for nothing', async () => {
    const kept = park(parkBox(VIEW));
    const { result } = renderHook(() => useParkFeatures(VIEW, kept));
    await flush();
    expect(Service.fetchParkFeatures).not.toHaveBeenCalled();
    expect(result.current.status).toBe('done');
    expect(result.current.park).toEqual(kept);
  });

  it('asks when what is kept does not cover the view', async () => {
    const kept = park(parkBox(NEXT_DOOR));
    const { result } = renderHook(() => useParkFeatures(VIEW, kept));
    await flush();
    expect(Service.fetchParkFeatures).toHaveBeenCalledTimes(1);
    expect(result.current.park.box).toEqual(parkBox(VIEW));
  });

  it('asks when what is kept holds nothing, since that may have been a mistake of a busy server', async () => {
    const { result } = renderHook(() => useParkFeatures(VIEW, emptyPark(parkBox(VIEW))));
    await flush();
    expect(Service.fetchParkFeatures).toHaveBeenCalledTimes(1);
    expect(result.current.park.places).toHaveLength(1);
  });

  it('is not troubled by kept details that are damaged or of an old kind', async () => {
    const { result } = renderHook(() => useParkFeatures(VIEW, { version: 0, box: parkBox(VIEW) }));
    await flush();
    expect(Service.fetchParkFeatures).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('done');
  });

  it('says why when the servers cannot be reached, and keeps what it had', async () => {
    const { result, rerender } = renderHook(({ view }) => useParkFeatures(view), { initialProps: { view: VIEW } });
    await flush();
    const first = result.current.park;
    Service.fetchParkFeatures.mockRejectedValue(Object.assign(new Error('Overpass request failed'), { details: 'ovp.dresel.systems busy (429)' }));
    rerender({ view: NEXT_DOOR });
    await flush();
    expect(result.current.status).toBe('error');
    expect(result.current.details).toBe('ovp.dresel.systems busy (429)');
    expect(result.current.park).toBe(first);
  });

  it('has no details to give for a failure that does not say', async () => {
    Service.fetchParkFeatures.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useParkFeatures(VIEW));
    await flush();
    expect(result.current).toEqual({ park: null, status: 'error', details: '' });
  });

  it('asks the servers afresh when told to try again, even for the ground it already has', async () => {
    const { result, rerender } = renderHook(({ tryAgain }) => useParkFeatures(VIEW, null, tryAgain), { initialProps: { tryAgain: 0 } });
    await flush();
    Service.fetchParkFeatures.mockClear();
    rerender({ tryAgain: 1 });
    expect(result.current.status).toBe('loading');
    await flush();
    expect(Service.fetchParkFeatures).toHaveBeenCalledTimes(1);
    expect(Service.fetchParkFeatures).toHaveBeenCalledWith(parkBox(VIEW), { fresh: true });
    expect(result.current.status).toBe('done');
  });

  it('asks afresh after a failure when told to try again, with the details cleared while it does', async () => {
    Service.fetchParkFeatures.mockRejectedValueOnce(Object.assign(new Error('x'), { details: 'no connection' }));
    const { result, rerender } = renderHook(({ tryAgain }) => useParkFeatures(VIEW, null, tryAgain), { initialProps: { tryAgain: 0 } });
    await flush();
    expect(result.current.status).toBe('error');
    rerender({ tryAgain: 1 });
    expect(result.current).toMatchObject({ status: 'loading', details: '' });
    await flush();
    expect(result.current.status).toBe('done');
    expect(Service.fetchParkFeatures).toHaveBeenLastCalledWith(parkBox(VIEW), { fresh: true });
  });

  it('does not ask twice for the same view when the screen draws again', async () => {
    const { rerender } = renderHook(({ view }) => useParkFeatures(view), { initialProps: { view: VIEW } });
    await flush();
    rerender({ view: { ...VIEW } });
    rerender({ view: { ...VIEW, south: VIEW.south + 0.0001 } });
    await flush();
    expect(Service.fetchParkFeatures).toHaveBeenCalledTimes(1);
  });
});
