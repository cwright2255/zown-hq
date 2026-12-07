// services/exerciseDbService.js, extractExerciseVideoUrl: the video of a movement, when the exercise record carries one. The GIF and the picture
// are extractExerciseMediaUrl's; a record with only those has no video, and the workout screen shows the picture instead.
import { extractExerciseVideoUrl, extractExerciseMediaUrl } from '../services/exerciseDbService';

describe('extractExerciseVideoUrl', () => {
  it('reads a video field named as one', () => {
    expect(extractExerciseVideoUrl({ videoUrl: 'https://cdn.example.com/a.mp4' })).toBe('https://cdn.example.com/a.mp4');
    expect(extractExerciseVideoUrl({ video: ' https://cdn.example.com/b.mp4 ' })).toBe('https://cdn.example.com/b.mp4');
  });

  it('reads the videos by resolution, preferring 480p, then the other sizes', () => {
    expect(extractExerciseVideoUrl({ videoUrls: { '720p': 'https://c.example.com/720.mp4', '480p': 'https://c.example.com/480.mp4' } })).toBe('https://c.example.com/480.mp4');
    expect(extractExerciseVideoUrl({ videoUrls: { '1080p': 'https://c.example.com/1080.mp4' } })).toBe('https://c.example.com/1080.mp4');
  });

  it('reads a media entry of type video', () => {
    expect(extractExerciseVideoUrl({ media: { type: 'video', url: 'https://c.example.com/m.mp4' } })).toBe('https://c.example.com/m.mp4');
    expect(extractExerciseVideoUrl({ media: { type: 'image', url: 'https://c.example.com/m.png' } })).toBeNull();
  });

  it('does not take a GIF or a picture for a video', () => {
    expect(extractExerciseVideoUrl({ gifUrls: { '480p': 'https://c.example.com/a.gif' }, imageUrl: 'https://c.example.com/a.png' })).toBeNull();
  });

  it('ignores anything that is not a web address', () => {
    expect(extractExerciseVideoUrl({ videoUrl: 'file:///private/a.mp4' })).toBeNull();
    expect(extractExerciseVideoUrl({ videoUrl: 'javascript:alert(1)' })).toBeNull();
    expect(extractExerciseVideoUrl({ videoUrl: 42 })).toBeNull();
    expect(extractExerciseVideoUrl({ videoUrls: { '480p': 'not a url' } })).toBeNull();
  });

  it('gives null for no record', () => {
    expect(extractExerciseVideoUrl(null)).toBeNull();
    expect(extractExerciseVideoUrl(undefined)).toBeNull();
    expect(extractExerciseVideoUrl('a string')).toBeNull();
    expect(extractExerciseVideoUrl({})).toBeNull();
  });

  it('leaves the picture lookup as it was: GIF first, then pictures', () => {
    expect(extractExerciseMediaUrl({ gifUrls: { '480p': 'https://c.example.com/a.gif' }, imageUrl: 'https://c.example.com/a.png' })).toBe('https://c.example.com/a.gif');
    expect(extractExerciseMediaUrl({ imageUrl: 'https://c.example.com/a.png' })).toBe('https://c.example.com/a.png');
  });
});
