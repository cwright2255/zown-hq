// hooks/useExerciseThumbs.js
//
// The pictures of the exercises named in `names`, as { [name]: { square, landscape, portrait } | null }, with what is known at once (kept from before) and the
// rest as it arrives. A name with no entry is not known yet; null is "YMove has no picture of it". The names go in the order they matter (services/exerciseThumbs.js).
import { useEffect, useState } from 'react';
import { loadThumbs, knownThumbs, subscribeThumbs } from '@/services/exerciseThumbs';

export function useExerciseThumbs(names) {
  const list = Array.isArray(names) ? names.filter((n) => typeof n === 'string' && n.trim()) : [];
  const key = list.join('\u0001');
  const [thumbs, setThumbs] = useState(() => knownThumbs(list));

  useEffect(() => {
    const refresh = () => setThumbs(knownThumbs(list));
    const stop = subscribeThumbs(refresh);
    loadThumbs(list).then(refresh);
    return stop;
    // `list` is rebuilt on every render; `key` says when it has changed.
  }, [key]);

  return thumbs;
}
