// Strava's API agreement lets an app show a person's Strava data to that person only. In Zown that means the Strava activities (the
// getRookActivities function, functions/src/stravaActivities.js, lib/stravaActivities.js, services/stravaActivityService.js and
// app/strava-activities.jsx) stay a closed island: nothing saves them, counts them for XP, challenges or leaderboards, puts them in a share,
// or gives them to the Coach or the Today brief.
//
// These tests read the source. If one fails, someone has connected the island to something: that is a decision about Strava's data, not a
// test to adjust. Read the agreement (developers.strava.com), and if the change is allowed, change the lists below on purpose.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const SOURCE_DIRS = ['app', 'components', 'constants', 'data', 'hooks', 'lib', 'services', 'src', 'store', 'types', 'utils', 'functions/src'];
const EXTS = ['.js', '.jsx', '.ts', '.tsx'];

const ISLAND = [
  'functions/src/stravaActivities.js',
  'lib/stravaActivities.js',
  'services/stravaActivityService.js',
  'app/strava-activities.jsx',
];

const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const isFile = (rel) => { try { return fs.statSync(path.join(root, rel)).isFile(); } catch { return false; } };

function sources(dir, out = []) {
  let entries = [];
  try { entries = fs.readdirSync(path.join(root, dir), { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) {
      if (e.name !== 'node_modules') sources(rel, out);
    } else if (EXTS.includes(path.extname(e.name))) {
      out.push(rel);
    }
  }
  return out;
}
const ALL = SOURCE_DIRS.flatMap((d) => sources(d));

// The code of a file without its comments (the island's own comments say "not Firestore", "not saved", and so on).
const code = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

// Every module a file imports, requires or imports lazily, as written.
function specifiers(rel) {
  const text = code(read(rel));
  const out = new Set();
  const re = /(?:\bfrom\s+|\brequire\(\s*|\bimport\(\s*|^\s*import\s+)['"]([^'"]+)['"]/gm;
  let m;
  while ((m = re.exec(text))) out.add(m[1]);
  return [...out];
}

// The file in this app a specifier means, or null for a package.
function resolve(fromRel, spec) {
  let base;
  if (spec.startsWith('@/')) base = spec.slice(2);
  else if (spec.startsWith('.')) base = path.posix.join(path.posix.dirname(fromRel), spec);
  else return null;
  const candidates = [base, ...EXTS.map((e) => base + e), ...EXTS.map((e) => `${base}/index${e}`)];
  return candidates.find(isFile) || null;
}

// Everything a file reaches by imports, itself included.
function closure(startRel, stopAt = []) {
  const seen = new Set([startRel]);
  const queue = [startRel];
  while (queue.length) {
    const rel = queue.shift();
    if (stopAt.includes(rel)) continue;
    for (const spec of specifiers(rel)) {
      const next = resolve(rel, spec);
      if (next && !seen.has(next)) { seen.add(next); queue.push(next); }
    }
  }
  return seen;
}

describe('the Strava files are a closed island', () => {
  it('exist where this test expects them', () => {
    ISLAND.forEach((rel) => expect({ rel, there: isFile(rel) }).toEqual({ rel, there: true }));
  });

  it('are imported by nothing else: only the cloud functions file takes its own server module', () => {
    const importers = ALL.filter((rel) => !ISLAND.includes(rel))
      .filter((rel) => specifiers(rel).some((spec) => ISLAND.includes(resolve(rel, spec))))
      .sort();
    expect(importers).toEqual(['functions/src/index.js']);
    expect(specifiers('functions/src/index.js').map((s) => resolve('functions/src/index.js', s)).filter((r) => ISLAND.includes(r))).toEqual(['functions/src/stravaActivities.js']);
  });

  it('are named only in the files that have a reason to', () => {
    const named = ALL.filter((rel) => /strava/i.test(read(rel))).sort();
    expect(named).toEqual([
      'app/_layout.jsx', // the route
      'app/health.jsx', // the line that says what Strava brings
      'app/profile/privacy-policy.jsx',
      'app/rook-connect.jsx', // the link to the screen
      'app/strava-activities.jsx',
      'components/TrainingLoadCard.jsx', // a comment about Strava as another app
      'functions/src/index.js',
      'functions/src/stravaActivities.js',
      'lib/stravaActivities.js',
      'lib/trainingLoad.js', // a comment about Strava as another app
      'services/rookService.js', // the list of providers ROOK connects
      'services/stravaActivityService.js',
    ].sort());
  });

  it('take in only what they need: no store but the distance setting, no Coach, no XP, no share', () => {
    const allowed = {
      'functions/src/stravaActivities.js': [],
      'lib/stravaActivities.js': ['./localDate', './distanceUnits', './runDetail', './runStats'],
      'services/stravaActivityService.js': ['@/services/callProxy', '@/lib/stravaActivities'],
      'app/strava-activities.jsx': [
        'react', 'react-native', 'expo-router', '@/components/ScreenHeader', '@/constants/theme', '@/store/settingsStore',
        '@/services/stravaActivityService', '@/lib/upgradePrompt', '@/lib/stravaActivities',
      ],
    };
    for (const rel of ISLAND) {
      const extra = specifiers(rel).filter((s) => !allowed[rel].includes(s));
      expect({ rel, extra }).toEqual({ rel, extra: [] });
    }
  });

  it('reach no storage, Firestore, sharing or analytics, however far their imports go', () => {
    const forbidden = /firebase|async-storage|secure-store|file-system|expo-sharing|zustand|analytics|segment|amplitude|sentry|crashlytics/i;
    for (const start of ['lib/stravaActivities.js', 'services/stravaActivityService.js', 'functions/src/stravaActivities.js']) {
      // services/callProxy.js is the one way to call a cloud function: it carries a request and an answer and keeps neither, so the walk stops there.
      for (const rel of closure(start, ['services/callProxy.js'])) {
        if (rel === 'services/callProxy.js') continue;
        const bad = specifiers(rel).filter((s) => forbidden.test(s));
        expect({ start, rel, bad }).toEqual({ start, rel, bad: [] });
        expect({ start, rel, store: /^(store|services)\//.test(rel) && rel !== 'services/stravaActivityService.js' }).toEqual({ start, rel, store: false });
      }
    }
  });

  it('do not save, send or share anything in their own code', () => {
    const bad = /AsyncStorage|SecureStore|persist\(|setDoc|addDoc|updateDoc|deleteDoc|firebase\/firestore|firebase-admin|getFirestore|Share\.share|expo-sharing|expo-file-system|logEvent|trackEvent|Linking\.openURL|mailto:|clipboard/i;
    for (const rel of ISLAND) {
      expect({ rel, hit: (code(read(rel)).match(bad) || [])[0] || null }).toEqual({ rel, hit: null });
    }
  });
});

describe('what feeds the Coach, the Today brief, XP, challenges, leaderboards and shares cannot reach them', () => {
  const sharing = ALL.filter((rel) => /Share\.share\(|expo-sharing/.test(code(read(rel)))).concat(ALL.filter((rel) => /^lib\/\w*[sS]hare\w*\.js$/.test(rel)));
  const ROOTS = [
    // The Coach
    'services/coachService.js', 'services/coachSnapshotService.js', 'services/coachActionService.js', 'services/coachMemoryService.js',
    'app/coach.jsx', 'lib/coachSignals.js', 'lib/coachActions.js', 'lib/coachCatalog.js', 'lib/coachCalendar.js', 'lib/coachMemory.js',
    // The Today brief and what the Home screen shows of the day
    'services/briefService.js', 'lib/homeWidgetData.js', 'app/hq.jsx',
    // XP, levels, challenges, duels, leaderboards, streaks
    'functions/src/xpRules.js', 'functions/src/xpLedger.js', 'functions/src/lifetimeTotals.js', 'functions/src/duelSettle.js',
    'functions/src/challengeCreate.js', 'functions/src/challengePeriods.js', 'functions/src/postCounters.js', 'functions/src/trainingState.js',
    'app/leaderboard.jsx', 'app/challenges.jsx', 'app/workout/complete.jsx', 'store/challengeStore.js', 'store/duelStore.js',
    'store/communityStore.js', 'store/runningStore.js', 'services/streakService.js', 'services/sessionService.js',
    // Recovery, which goes to the Coach and the Today brief
    'store/healthStore.js', 'services/wearableService.js', 'services/trainingStateService.js', 'lib/healthInsights.js',
    // Everything that shares
    ...sharing,
  ];

  it('start from files that exist, so a rename cannot make this test skip them', () => {
    const missing = ROOTS.filter((rel) => !isFile(rel));
    expect(missing).toEqual([]);
    expect(sharing.length).toBeGreaterThan(3);
  });

  it.each([...new Set(ROOTS)])('%s reaches no Strava file by any import', (rel) => {
    const reached = [...closure(rel)].filter((r) => ISLAND.includes(r));
    expect(reached).toEqual([]);
  });

  it('includes the ROOK recovery path that feeds the Coach, which ignores a reading that is only from Strava', () => {
    const fn = read('functions/src/index.js');
    const start = fn.indexOf('export const getRookRecoveryData');
    const body = fn.slice(start, fn.indexOf('export const getRookSdkCredentials'));
    expect(body).toMatch(/onlyStrava\(sleepSources\)/);
    expect(body).toMatch(/onlyStrava\(physicalSources\)/);
    expect(body).toMatch(/withoutStrava\(/);
  });
});

describe('getRookActivities writes nothing and logs no activity', () => {
  const fn = read('functions/src/index.js');
  const start = fn.indexOf('export const getRookActivities');
  const end = fn.indexOf('const CADENCE_GUIDANCE');
  const body = code(fn.slice(start, end));

  it('is a function of its own in index.js', () => {
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
  });

  it('has no write to Firestore, and no other database or storage call', () => {
    expect(body).not.toMatch(/getFirestore|\bdb\b|\.set\(|\.update\(|\.add\(|\.delete\(|runTransaction|FieldValue|getStorage|bucket|setDoc|messaging|getMessaging/);
  });

  it('logs one thing only: a status code when ROOK refuses', () => {
    const logs = body.match(/console\.\w+\([^;]*\);/g) || [];
    expect(logs).toEqual(["console.warn('[getRookActivities] request failed', { status: lastStatus });"]);
    expect(body).not.toMatch(/logger\.|JSON\.stringify/);
  });

  it('is the only place the activities are built', () => {
    expect(fn.match(/stravaActivities\(/g)).toHaveLength(1);
    expect(fn.match(/stravaActivities\(events\)/g)).toHaveLength(1);
  });

  it('is part of Pro, like connecting Strava', () => {
    expect(body).toMatch(/requireAuth\(req\.auth\);\s*await requireFeature\(uid, 'wearableSync'\);/);
  });
});

describe('the privacy policy says it', () => {
  it('names Strava through ROOK, that it is not saved, shared or used for XP, challenges, leaderboards or Coach Z', () => {
    const text = read('app/profile/privacy-policy.jsx');
    expect(text).toMatch(/Strava, through ROOK/);
    expect(text).toMatch(/They are not saved on our servers, shared, or used for XP, challenges, leaderboards or Coach Z\./);
  });
});
