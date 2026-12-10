// functions/safety/appModules.js
//
// Lets the Coach-actions check (runActions.js) use the app's own action code, the same files the phone runs, instead of a copy that could drift:
// lib/coachActions.js (the instructions the model is given, the reader of its reply and the checks the app puts every action through) and
// lib/coachCatalog.js (the programs message) and lib/coachCalendar.js (the list of events it may move or delete). The app writes its imports without ".js" ("./dietProfile"), which a bundler resolves and Node
// does not, so the files are copied into a temporary folder with each of those imports given its ".js", and that copy is loaded.
//
// Only relative imports are followed. A file that imports a package (react-native, firebase, a store) cannot be loaded this way, and the loader
// says so by name: that is the signal that a module the check depends on stopped being pure, which the app's own tests are meant to prevent.
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, relative, resolve, sep, posix } from 'node:path';
import { pathToFileURL } from 'node:url';

// import x from './a'   export { y } from '../b'   import './side-effect'   (also over several lines, with either kind of quote)
const FROM_RE = /(\b(?:from|import)\s*)(['"])([^'"\n]+)\2/g;
// import('./lazy') and require('./x') cannot be rewritten the same way, so they are not allowed.
const DYNAMIC_RE = /(?:^|[^\w$.])(?:import|require)\s*\(/;

const isRelative = (spec) => spec === '.' || spec === '..' || spec.startsWith('./') || spec.startsWith('../');

// Code with the comments and strings taken out, so a word in a comment is not read as an import.
function codeOnly(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1 ');
}

/**
 * Every module a source file imports, in order, each once: { relative: ['./a', '../b'], packages: ['react'] }.
 * @throws when the file loads something in a way that cannot be followed (import() or require())
 */
export function importsOf(source) {
  const code = codeOnly(source);
  if (DYNAMIC_RE.test(code)) throw new Error('uses import() or require(), which the check cannot follow');
  const rel = [];
  const pkg = [];
  for (const match of code.matchAll(FROM_RE)) {
    const spec = match[3];
    const list = isRelative(spec) ? rel : pkg;
    if (!list.includes(spec)) list.push(spec);
  }
  return { relative: rel, packages: pkg };
}

/** The file a relative import means, as a path with ".js", or null when there is none. `exists` says whether a path is a file. */
export function resolveImport(fromFile, spec, exists) {
  const base = resolve(dirname(fromFile), spec);
  for (const candidate of [base, `${base}.js`, join(base, 'index.js')]) {
    if (exists(candidate)) return candidate;
  }
  return null;
}

/** A source file with each relative import in `names` ({ './a': './a.js' }) written as its new name. Anything else is left as it is. */
export function rewriteImports(source, names) {
  return source.replace(FROM_RE, (all, lead, quote, spec) => (Object.hasOwn(names, spec) ? `${lead}${quote}${names[spec]}${quote}` : all));
}

// "./a.js" from a file in lib/ to a file in lib/, "../data/b.js" to one elsewhere.
function specifierBetween(fromFile, toFile) {
  const rel = relative(dirname(fromFile), toFile).split(sep).join(posix.sep);
  return rel.startsWith('.') ? rel : `./${rel}`;
}

const isFile = (path) => existsSync(path) && statSync(path).isFile();

/**
 * Copies the entry files and every file they import (relative imports only) into a new folder, with the imports given their ".js", and says
 * where. `root` is the folder the app's lib/ and data/ are in; entries are paths inside it ("lib/coachActions.js").
 * @returns {{ dir: string, files: string[], entries: Record<string, string> }}  dir: the temporary folder; files: what was copied (relative to root); entries: the copy of each entry
 */
export function copyAppModules(root, entries) {
  const absRoot = resolve(root);
  const dir = mkdtempSync(join(tmpdir(), 'zown-app-'));
  try {
    const queue = entries.map((e) => resolve(absRoot, e));
    const seen = new Set();
    while (queue.length) {
      const file = queue.shift();
      if (seen.has(file)) continue;
      seen.add(file);
      const label = relative(absRoot, file);
      if (!isFile(file)) throw new Error(`${label} is not a file`);
      const source = readFileSync(file, 'utf8');
      let found;
      try {
        found = importsOf(source);
      } catch (err) {
        throw new Error(`${label} ${err.message}`);
      }
      if (found.packages.length) {
        throw new Error(`${label} imports ${found.packages.map((p) => `"${p}"`).join(', ')}, which the check cannot load. The modules it uses have to stay pure (no React Native, Firebase or store imports)`);
      }
      const names = {};
      for (const spec of found.relative) {
        const target = resolveImport(file, spec, isFile);
        if (!target) throw new Error(`${label} imports "${spec}", which is not there`);
        if (relative(absRoot, target).startsWith('..')) throw new Error(`${label} imports "${spec}", which is outside the app folder`);
        names[spec] = specifierBetween(file, target);
        queue.push(target);
      }
      const out = join(dir, label);
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, rewriteImports(source, names));
    }
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module', private: true }));
    return { dir, files: [...seen].map((f) => relative(absRoot, f)).sort(), entries: Object.fromEntries(entries.map((e) => [e, join(dir, e)])) };
  } catch (err) {
    rmSync(dir, { recursive: true, force: true });
    throw err;
  }
}

// The modules the Coach-actions check uses, by the name it knows them by.
const APP_MODULES = {
  coachActions: 'lib/coachActions.js',
  coachCatalog: 'lib/coachCatalog.js',
  coachCalendar: 'lib/coachCalendar.js',
  coachFeedback: 'lib/coachFeedback.js',
  programSchedule: 'lib/programSchedule.js',
  dietProfile: 'lib/dietProfile.js',
  workoutPrograms: 'data/workoutPrograms.js',
};

/**
 * The app's Coach modules, loaded: { coachActions, coachCatalog, coachFeedback, programSchedule, dietProfile, workoutPrograms, files }.
 * @param {string} root  the expo folder
 */
export async function loadAppModules(root) {
  const copy = copyAppModules(root, Object.values(APP_MODULES));
  try {
    const loaded = {};
    for (const [name, file] of Object.entries(APP_MODULES)) loaded[name] = await import(pathToFileURL(copy.entries[file]).href);
    return { ...loaded, files: copy.files };
  } finally {
    rmSync(copy.dir, { recursive: true, force: true });
  }
}
