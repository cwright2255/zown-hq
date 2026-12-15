// lib/thumbnailPick.js: which picture goes where, with no picture on two places when that can be helped.
import { thumbUrl, firstNames, askOrder, pickDistinct } from '../lib/thumbnailPick';

const pic = (id) => ({ square: `https://img.example.com/${id}-s.jpg`, landscape: `https://img.example.com/${id}-l.jpg`, portrait: `https://img.example.com/${id}-p.jpg` });

describe('the address of a picture', () => {
  it('is the cut asked for', () => {
    expect(thumbUrl(pic('a'), 'landscape')).toBe('https://img.example.com/a-l.jpg');
    expect(thumbUrl(pic('a'), 'portrait')).toBe('https://img.example.com/a-p.jpg');
    expect(thumbUrl(pic('a'))).toBe('https://img.example.com/a-s.jpg');
  });

  it('is another cut when it has not that one (any picture beats a grey box)', () => {
    expect(thumbUrl({ square: 'https://img.example.com/a-s.jpg', landscape: null, portrait: null }, 'landscape')).toBe('https://img.example.com/a-s.jpg');
    expect(thumbUrl({ portrait: 'https://img.example.com/a-p.jpg' }, 'square')).toBe('https://img.example.com/a-p.jpg');
  });

  it.each([
    ['nothing', null],
    ['"none"', undefined],
    ['text', 'https://img.example.com/a.jpg'],
    ['an entry with no address', { square: null, landscape: null, portrait: null }],
    ['addresses that are not https', { square: 'http://img.example.com/a.jpg', landscape: 'javascript:alert(1)' }],
    ['an address with a space in it', { square: 'https://img.example.com/a b.jpg' }],
  ])('is nothing for %s', (_name, entry) => {
    expect(thumbUrl(entry, 'square')).toBeNull();
  });
});

describe('the first names of a workout', () => {
  it('are the first three different exercise names, in order, whatever the case', () => {
    const exercises = [{ name: 'Plank' }, { name: 'plank ' }, { name: 'Push-Up' }, { name: 'Glute Bridge' }, { name: 'Bird Dog' }];
    expect(firstNames(exercises)).toEqual(['Plank', 'Push-Up', 'Glute Bridge']);
    expect(firstNames(exercises, 5)).toEqual(['Plank', 'Push-Up', 'Glute Bridge', 'Bird Dog']);
  });

  it('read a list of names as well, and leave out what is not a name', () => {
    expect(firstNames(['Plank', '', null, 7, { name: '  ' }, { id: 1 }, 'Squat'], 3)).toEqual(['Plank', 'Squat']);
  });

  it('are none for something that is not a list', () => {
    expect(firstNames(undefined)).toEqual([]);
    expect(firstNames('Plank')).toEqual([]);
    expect(firstNames([{ name: 'Plank' }], 0)).toEqual([]);
  });
});

describe('the order names are asked in', () => {
  it('has every place\'s first name before any place\'s second, each name once', () => {
    const lists = [['Plank', 'Squat', 'Lunge'], ['Push-Up', 'plank'], ['Row']];
    expect(askOrder(lists)).toEqual(['Plank', 'Push-Up', 'Row', 'Squat', 'Lunge']);
  });

  it('is nothing for nothing', () => {
    expect(askOrder(undefined)).toEqual([]);
    expect(askOrder([[], null])).toEqual([]);
  });
});

describe('one picture for each place', () => {
  const thumbs = { Plank: pic('plank'), Squat: pic('squat'), Lunge: pic('lunge'), Row: null };

  it('is the first name\'s picture for each place, in the cut asked for', () => {
    const picks = pickDistinct([['Squat'], ['Lunge']], thumbs, 'landscape');
    expect(picks).toEqual([{ name: 'Squat', url: 'https://img.example.com/squat-l.jpg' }, { name: 'Lunge', url: 'https://img.example.com/lunge-l.jpg' }]);
  });

  it('keeps one picture off two places: the later place takes its next name', () => {
    const picks = pickDistinct([['Plank', 'Squat'], ['Plank', 'Lunge'], ['Plank', 'Row', 'Squat']], thumbs);
    expect(picks.map((p) => p.name)).toEqual(['Plank', 'Lunge', 'Squat']);
    expect(new Set(picks.map((p) => p.url)).size).toBe(3);
  });

  it('goes past a name that has no picture, or is not known yet', () => {
    const picks = pickDistinct([['Row', 'Zottman', 'Squat']], thumbs, 'square');
    expect(picks).toEqual([{ name: 'Squat', url: 'https://img.example.com/squat-s.jpg' }]);
  });

  it('repeats a picture rather than leave a box grey, when a place has no other', () => {
    const picks = pickDistinct([['Plank'], ['Plank'], ['Plank', 'Row']], thumbs);
    expect(picks.map((p) => p && p.name)).toEqual(['Plank', 'Plank', 'Plank']);
  });

  it('gives a place that knows nothing null, and still gives the others theirs', () => {
    const picks = pickDistinct([['Row'], ['Zottman'], ['Squat']], thumbs, 'square');
    expect(picks).toEqual([null, null, { name: 'Squat', url: 'https://img.example.com/squat-s.jpg' }]);
  });

  it('takes the picture it can with the places before it first (the order of the places is the order of the claim)', () => {
    const picks = pickDistinct([['Plank', 'Squat'], ['Plank']], thumbs);
    expect(picks.map((p) => p.name)).toEqual(['Plank', 'Plank']); // the second has no other: it repeats
    const better = pickDistinct([['Squat', 'Plank'], ['Plank']], thumbs);
    expect(better.map((p) => p.name)).toEqual(['Squat', 'Plank']);
  });

  it('is nothing, with no places or no pictures known', () => {
    expect(pickDistinct([], thumbs)).toEqual([]);
    expect(pickDistinct(undefined, thumbs)).toEqual([]);
    expect(pickDistinct([['Plank']], undefined)).toEqual([null]);
  });
});
