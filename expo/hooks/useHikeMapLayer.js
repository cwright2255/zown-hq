// hooks/useHikeMapLayer.js
//
// The picture the hiking maps show ('map' or 'satellite') and the way to change it: [layer, setLayer]. Every screen that uses it sees the
// same choice at once (the trail page stays open under the hike screen), and the kept choice is read each time a screen opens.

import { useState, useEffect, useCallback } from 'react';
import { getHikeMapLayer, loadHikeMapLayer, setHikeMapLayer, subscribeHikeMapLayer } from '@/services/hikeMapLayer';

export function useHikeMapLayer() {
  const [layer, setLayer] = useState(getHikeMapLayer);
  useEffect(() => {
    const stop = subscribeHikeMapLayer(setLayer);
    loadHikeMapLayer(); // tells this screen (and the others) if what was kept is not what they hold
    return stop;
  }, []);
  const choose = useCallback((next) => { setHikeMapLayer(next); }, []);
  return [layer, choose];
}
