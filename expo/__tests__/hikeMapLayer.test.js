const mockStorage = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k) => (k in mockStorage ? mockStorage[k] : null)),
    setItem: jest.fn(async (k, v) => { mockStorage[k] = String(v); }),
    removeItem: jest.fn(async (k) => { delete mockStorage[k]; }),
  },
}));

// The service holds the choice in memory, so each test loads a fresh copy of it.
let service;
let AsyncStorage;
beforeEach(() => {
  Object.keys(mockStorage).forEach((k) => delete mockStorage[k]);
  jest.resetModules();
  AsyncStorage = require('@react-native-async-storage/async-storage').default;
  service = require('../services/hikeMapLayer');
});

describe('the picture the hiking maps show', () => {
  it('is the grey map until a choice is made', async () => {
    expect(service.getHikeMapLayer()).toBe('map');
    await expect(service.loadHikeMapLayer()).resolves.toBe('map');
  });

  it('keeps the satellite choice on the phone, under one key, and reads it back', async () => {
    expect(service.HIKE_MAP_LAYER_KEY).toBe('zown:hikeMap:layer:v1');
    await expect(service.setHikeMapLayer('satellite')).resolves.toBe('satellite');
    expect(mockStorage[service.HIKE_MAP_LAYER_KEY]).toBe('satellite');
    expect(service.getHikeMapLayer()).toBe('satellite');
    jest.resetModules();
    const again = require('../services/hikeMapLayer');
    expect(again.getHikeMapLayer()).toBe('map'); // a new start knows nothing until it reads
    await expect(again.loadHikeMapLayer()).resolves.toBe('satellite');
    expect(again.getHikeMapLayer()).toBe('satellite');
  });

  it('keeps nothing for the grey map, so the key is gone', async () => {
    await service.setHikeMapLayer('satellite');
    await service.setHikeMapLayer('map');
    expect(service.HIKE_MAP_LAYER_KEY in mockStorage).toBe(false);
    expect(service.getHikeMapLayer()).toBe('map');
  });

  it.each([[undefined], [null], [''], ['terrain'], ['hybrid'], ['Satellite'], [1], [true]])('takes %p to be the grey map', async (value) => {
    await service.setHikeMapLayer('satellite');
    await service.setHikeMapLayer(value);
    expect(service.getHikeMapLayer()).toBe('map');
    expect(service.HIKE_MAP_LAYER_KEY in mockStorage).toBe(false);
  });

  it.each([['terrain'], ['Satellite'], [''], ['true'], ['{"layer":"satellite"}']])('reads %p, which is not the satellite choice, as the grey map', async (kept) => {
    mockStorage[service.HIKE_MAP_LAYER_KEY] = kept;
    await expect(service.loadHikeMapLayer()).resolves.toBe('map');
  });

  it('shows the grey map when the phone cannot be read, and says nothing', async () => {
    AsyncStorage.getItem.mockRejectedValueOnce(new Error('unreadable'));
    await expect(service.loadHikeMapLayer()).resolves.toBe('map');
  });

  it('still makes the choice when the phone will not keep it, and says so once in the log', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    AsyncStorage.setItem.mockRejectedValueOnce(new Error('full'));
    await expect(service.setHikeMapLayer('satellite')).resolves.toBe('satellite');
    expect(service.getHikeMapLayer()).toBe('satellite');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('[hikeMapLayer] could not keep the choice:', 'full');
    warn.mockRestore();
  });

  it('tells whoever listens when the choice changes, and only then', async () => {
    const seen = jest.fn();
    service.subscribeHikeMapLayer(seen);
    await service.setHikeMapLayer('satellite');
    await service.setHikeMapLayer('satellite'); // no change
    await service.setHikeMapLayer('map');
    expect(seen.mock.calls.map((c) => c[0])).toEqual(['satellite', 'map']);
  });

  it('tells them when a read finds a different choice than they hold, and not when it finds the same', async () => {
    const seen = jest.fn();
    service.subscribeHikeMapLayer(seen);
    await service.loadHikeMapLayer();
    expect(seen).not.toHaveBeenCalled();
    mockStorage[service.HIKE_MAP_LAYER_KEY] = 'satellite';
    await service.loadHikeMapLayer();
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen).toHaveBeenCalledWith('satellite');
    await service.loadHikeMapLayer();
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('goes back to the grey map when a read finds nothing kept (after log out)', async () => {
    await service.setHikeMapLayer('satellite');
    delete mockStorage[service.HIKE_MAP_LAYER_KEY]; // what log out does
    await expect(service.loadHikeMapLayer()).resolves.toBe('map');
  });

  it('stops telling a listener that has stopped, and keeps telling the others when one fails', async () => {
    const stopped = jest.fn();
    const stop = service.subscribeHikeMapLayer(stopped);
    service.subscribeHikeMapLayer(() => { throw new Error('screen gone'); });
    const last = jest.fn();
    service.subscribeHikeMapLayer(last);
    stop();
    await service.setHikeMapLayer('satellite');
    expect(stopped).not.toHaveBeenCalled();
    expect(last).toHaveBeenCalledWith('satellite');
  });

  it('does not let a read that began before a choice undo it', async () => {
    let finishRead;
    AsyncStorage.getItem.mockImplementationOnce(() => new Promise((resolve) => { finishRead = () => resolve(null); }));
    const reading = service.loadHikeMapLayer(); // began while nothing was kept
    await service.setHikeMapLayer('satellite'); // the person taps Satellite before it finishes
    finishRead();
    await expect(reading).resolves.toBe('satellite');
    expect(service.getHikeMapLayer()).toBe('satellite');
  });
});
