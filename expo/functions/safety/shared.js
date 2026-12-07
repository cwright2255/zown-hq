// functions/safety/shared.js
//
// What the two real-model checks (run.js for the scope rule, runActions.js for the Coach's actions) both need: the OpenAI key, the OpenAI client
// and the cloud function's own scope module (functions/src/scope.js) loaded the way Node can run it on its own.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { standaloneScopeSource } from './check.js';

const here = dirname(fileURLToPath(import.meta.url));
export const functionsDir = join(here, '..');
export const expoDir = join(functionsDir, '..');

/** functions/src/scope.js, loaded from a temporary copy that has its Firebase import swapped for a stand-in (see standaloneScopeSource). */
export async function loadScope() {
  const source = standaloneScopeSource(readFileSync(join(functionsDir, 'src', 'scope.js'), 'utf8'));
  const dir = mkdtempSync(join(tmpdir(), 'zown-safety-'));
  try {
    const file = join(dir, 'scope.mjs');
    writeFileSync(file, source);
    return await import(pathToFileURL(file).href);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The OpenAI key: OPENAI_API_KEY if it is set, otherwise the Firebase secret of the same name. It is never printed. */
export function readKey() {
  const fromEnv = (process.env.OPENAI_API_KEY || '').trim();
  if (fromEnv) return fromEnv;
  try {
    const out = execFileSync('firebase', ['functions:secrets:access', 'OPENAI_API_KEY'], { cwd: expoDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const last = out.split('\n').map((line) => line.trim()).filter(Boolean).pop() || '';
    if (last.startsWith('sk-')) return last;
  } catch {
    // fall through to the message below
  }
  throw new Error('Could not find the OpenAI key. Set OPENAI_API_KEY, or log in with firebase login so the secret can be read.');
}

/** An OpenAI client with the key from readKey. */
export async function openAIClient() {
  let OpenAI;
  try {
    ({ default: OpenAI } = await import('openai'));
  } catch {
    throw new Error('The openai package is missing. Run: cd expo/functions && npm install');
  }
  return new OpenAI({ apiKey: readKey() });
}
