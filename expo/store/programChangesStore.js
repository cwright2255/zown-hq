import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { db } from '../src/config/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { emptyChanges, sanitizeChanges, setSwap, clearSwap } from '@/lib/programChanges';

// What the person has changed in the Training Programs for themselves (lib/programChanges.js: the exercises they swapped). The programs are never
// edited; the screens lay these changes over them. Kept on the phone, and in the cloud (users/{uid}/data/programChanges), so a new phone has the same
// programs. Nothing here decides whether a swap is allowed: lib/programChanges.js checkSwap does that before the AI coach or a screen calls it.
//
// The cloud copy is one document { changes, updatedAt }. When the phone and the cloud disagree the later `updatedAt` wins as a whole. Writes wait
// for things to go quiet, and a write that has nothing new to say is skipped.

/** How long after the last change the cloud copy is written. */
export const PROGRAM_CHANGES_PUSH_DELAY_MS = 2000;

const stamp = () => new Date().toISOString();

// ---- the cloud copy --------------------------------------------------------

let lastSynced = null;
let chain = Promise.resolve();
let timer = null;

// Writes what is held NOW; a write that has nothing new to say is skipped.
async function pushChanges(uid) {
  // Sync may have moved on to someone else since this write was queued; it must not touch their copy.
  if (useProgramChangesStore.getState().syncUid !== uid) return;
  try {
    const state = useProgramChangesStore.getState();
    const snapshot = JSON.stringify(sanitizeChanges(state.changes));
    // Someone who has never changed a program does not need a document in the cloud.
    if (snapshot === lastSynced || (lastSynced === null && snapshot === JSON.stringify(emptyChanges()))) return;
    // Firestore refuses `undefined` anywhere in a document, so the copy that is sent is the one that went through JSON.
    await setDoc(doc(db, 'users', uid, 'data', 'programChanges'), { changes: JSON.parse(snapshot), updatedAt: state.updatedAt || stamp() });
    lastSynced = snapshot;
  } catch (e) {
    console.warn('[programChangesStore] sync error:', e?.message);
  }
}

export const useProgramChangesStore = create(
  persist(
    (set, get) => ({
      changes: emptyChanges(),
      updatedAt: '',
      syncUid: null,

      // Takes the cloud copy if it is newer than this phone's, then keeps the cloud copy up to date.
      startSync: async (uid) => {
        if (!uid) return;
        // Another person signing in on this phone starts from their own copy, not the last person's.
        if (get().syncUid && get().syncUid !== uid) {
          lastSynced = null;
          set({ changes: emptyChanges(), updatedAt: '', syncUid: null });
        }
        try {
          const snap = await getDoc(doc(db, 'users', uid, 'data', 'programChanges'));
          if (snap.exists()) {
            const cloud = snap.data() || {};
            const cloudAt = typeof cloud.updatedAt === 'string' ? cloud.updatedAt : '';
            if (cloudAt > get().updatedAt) {
              const changes = sanitizeChanges(cloud.changes);
              // What came from the cloud is already there: it does not need writing back.
              lastSynced = JSON.stringify(changes);
              set({ changes, updatedAt: cloudAt });
            }
          }
        } catch (e) {
          console.warn('[programChangesStore] load error:', e?.message);
        }
        set({ syncUid: uid });
      },

      // `original` is the exercise the program has on that day; `replacement` is what the person does instead (the original itself puts it back).
      swap: (programId, dayIndex, original, replacement) => {
        set((state) => ({ changes: setSwap(state.changes, programId, dayIndex, original, replacement), updatedAt: stamp() }));
      },

      // Puts the program's own exercise back.
      restore: (programId, dayIndex, original) => {
        set((state) => ({ changes: clearSwap(state.changes, programId, dayIndex, original), updatedAt: stamp() }));
      },
    }),
    {
      name: 'zown-program-changes-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ changes: sanitizeChanges(state.changes), updatedAt: state.updatedAt }),
      merge: (persisted, current) => ({
        ...current,
        changes: sanitizeChanges(persisted && persisted.changes),
        updatedAt: persisted && typeof persisted.updatedAt === 'string' ? persisted.updatedAt : '',
      }),
    }
  )
);

// Once sync is on, a change is written to the cloud when things have gone quiet (one write at a time, in order).
useProgramChangesStore.subscribe((state) => {
  if (!state.syncUid) return;
  const uid = state.syncUid;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    chain = chain.then(() => pushChanges(uid));
  }, PROGRAM_CHANGES_PUSH_DELAY_MS);
});
