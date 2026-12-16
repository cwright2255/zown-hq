// hooks/useParkFeatures.js
//
// The park details (land, water, roads, places, boundary: see lib/parkMap.js) for the ground a trail map shows. They arrive
// after the map is first drawn, which is fine: the map is complete without them, and gets better when they come.
//
//   view:     the ground in view ({ south, west, north, east }), or null while there is no trail to draw
//   kept:     the park details kept on the phone for this trail (lib/offlineTrails.js), or null; used when they cover the view,
//             so a trail saved for offline needs no signal and no second question
//   tryAgain: a number the screen bumps for "Try again": it asks the servers afresh
// Returns { park, status, details }:
//   status 'idle' (no view), 'skipped' (the ground is too wide to ask for), 'loading', 'done', or 'error' (details says why in a few words)
//   park is what is known so far (an earlier answer stays while a new area is asked for), or null.
import { useEffect, useRef, useState } from 'react';
import { fetchParkFeatures } from '../services/hikingService';
import { parkBox, boxContains, boxKey, slimPark, hasParkDetail } from '../lib/parkMap';
import { describeOsmFailure } from '../lib/osmTrails';

const IDLE = { park: null, status: 'idle', details: '' };

export function useParkFeatures(view, kept = null, tryAgain = 0) {
  const [state, setState] = useState(IDLE);
  const parkRef = useRef(null); // the park details on screen
  const triedRef = useRef(0); // the "Try again" count already acted on
  const viewKey = view ? boxKey(view) : '';

  useEffect(() => {
    if (!view) return undefined;
    let cancelled = false;
    const show = (next) => {
      if (cancelled) return;
      parkRef.current = next.park;
      setState(next);
    };
    const wanted = parkBox(view);
    if (!wanted) {
      show({ park: null, status: 'skipped', details: '' });
      return undefined;
    }
    const retrying = tryAgain !== triedRef.current;
    triedRef.current = tryAgain;
    if (!retrying) {
      if (parkRef.current && boxContains(parkRef.current.box, view)) { // what is on screen already covers it
        show({ park: parkRef.current, status: 'done', details: '' });
        return undefined;
      }
      const keptPark = slimPark(kept);
      if (keptPark && hasParkDetail(keptPark) && boxContains(keptPark.box, view)) { // a kept "nothing here" is not taken for an answer
        show({ park: keptPark, status: 'done', details: '' });
        return undefined;
      }
    }
    setState((s) => ({ ...s, status: 'loading', details: '' }));
    fetchParkFeatures(wanted, { fresh: retrying })
      .then((park) => show({ park, status: 'done', details: '' }))
      .catch((e) => {
        console.warn('[useParkFeatures] park details failed:', e?.message);
        show({ park: parkRef.current, status: 'error', details: describeOsmFailure(e).details });
      });
    return () => { cancelled = true; };
  }, [viewKey, tryAgain]);

  return state;
}
