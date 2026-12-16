// getTimeZone: the time zone of a place, from the National Weather Service lookup the forecast starts from.

const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

let getTimeZone;
beforeEach(() => {
  jest.resetModules();
  global.fetch = jest.fn();
  ({ getTimeZone } = require('../services/weatherService'));
});
afterEach(() => { delete global.fetch; });

describe('getTimeZone', () => {
  it("returns the place's time zone name from the point lookup", async () => {
    global.fetch.mockResolvedValue(reply(200, { properties: { timeZone: 'America/New_York' } }));
    await expect(getTimeZone(39.99, -75.01)).resolves.toBe('America/New_York');
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toBe('https://api.weather.gov/points/39.99,-75.01');
  });

  it('asks only once for places in the same kilometre square', async () => {
    global.fetch.mockResolvedValue(reply(200, { properties: { timeZone: 'America/Denver' } }));
    await getTimeZone(39.7392, -104.9903);
    await getTimeZone(39.7411, -104.9871);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    await getTimeZone(35.0, -106.6); // somewhere else
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('gives null, and does not throw, outside the US (the lookup says not found)', async () => {
    global.fetch.mockResolvedValue(reply(404, null));
    await expect(getTimeZone(51.5, -0.12)).resolves.toBeNull();
  });

  it('gives null, and does not throw, when the lookup fails', async () => {
    global.fetch.mockRejectedValue(new Error('offline'));
    await expect(getTimeZone(40, -75)).resolves.toBeNull();
    global.fetch.mockResolvedValue(reply(500, null));
    await expect(getTimeZone(41, -75)).resolves.toBeNull();
  });

  it('tries again later after a failure, since a failure is not remembered', async () => {
    global.fetch.mockRejectedValueOnce(new Error('offline'));
    await expect(getTimeZone(40, -75)).resolves.toBeNull();
    global.fetch.mockResolvedValue(reply(200, { properties: { timeZone: 'America/New_York' } }));
    await expect(getTimeZone(40, -75)).resolves.toBe('America/New_York');
  });

  it('does not keep an answer that is not a time zone name', async () => {
    global.fetch.mockResolvedValue(reply(200, { properties: { timeZone: 5 } }));
    await expect(getTimeZone(40, -75)).resolves.toBeNull();
    global.fetch.mockResolvedValue(reply(200, { properties: { timeZone: '' } }));
    await expect(getTimeZone(40, -75)).resolves.toBeNull();
    global.fetch.mockResolvedValue(reply(200, { properties: { timeZone: 'America/Chicago' } }));
    await expect(getTimeZone(40, -75)).resolves.toBe('America/Chicago');
  });

  it('makes no request for a position that is not a pair of numbers', async () => {
    await expect(getTimeZone(null, -75)).resolves.toBeNull();
    await expect(getTimeZone(40, undefined)).resolves.toBeNull();
    await expect(getTimeZone('40', '-75')).resolves.toBeNull();
    await expect(getTimeZone(NaN, 1)).resolves.toBeNull();
    await expect(getTimeZone(Infinity, 1)).resolves.toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
