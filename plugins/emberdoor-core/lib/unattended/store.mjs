/**
 * What a run with nobody present leaves on disk (ROADMAP M136), in two places.
 *
 * IN THE PERSON'S OWN FOLDER (`~/.claude/emberdoor/unattended/<project>/<sheet>/`), what decides:
 *   settings-<n>.json     what the session of that run is started with (lib/unattended/launch.mjs). The launcher removes it
 *                         when the session has ended; a `wrap-up` by hand does not, because that session may still run
 *   signed-<n>-<hash>.json  a hook of the plugin answered in that run: at its start, or for one call. The wrap-up removes them
 *   run-<n>.json          started once, with the sheet and its digest as they were then
 *   grant-<hash>.json     one permission, not used yet. `emberdoor decide` writes it
 *   used-<hash>.json      the same file, after its one use: renamed, so of two calls one gets it
 * IN THE STATE FOLDER OF THE PROJECT (`unattended/`), what a person reads:
 *   <sheet>/heartbeat, <sheet>/wrap-up-<n>.json, held.jsonl
 *
 * WHY A PERMISSION IS A FILE THAT IS TAKEN AWAY, and not a mark that is added: what is lost can then only refuse. A
 * record that was deleted, cannot be read, or never came along (a fresh checkout, a second worktree, a copy, another
 * computer: `<project>` is the hash of the real path) holds no permission, whatever decisions.jsonl says.
 * WHAT THIS CANNOT GUARANTEE: somebody who puts an older copy of the person's folder back (a restored backup, the
 * snapshot of a machine) brings a used permission back, and a program under the person's account can write one.
 */
import fs from 'node:fs';
import path from 'node:path';
import { keyFolder, writeIgnore } from '../corrections-key.mjs';
import { clean, cut } from '../printable.mjs';
import { readInside, safeAppend, safeMkdir, safeWrite } from '../safe-write.mjs';
import { SECRETS, holdsSecret } from '../secrets.mjs';
import { stateBase } from '../state-folders.mjs';
import { RUN_ID } from './presence.mjs';
import { canonical, sha256 } from './values.mjs';

export const FOLDER = 'unattended';
const MAX_SHOWN = 600;

export const folder = (root) => path.join(stateBase(root), FOLDER);
export const sheetFolder = (root, name) => path.join(folder(root), name);
export const parseRun = (run) => { const m = RUN_ID.exec(run ?? ''); return m && { name: m[1], n: Number(m[2]) }; };
/** Where the runs and permissions of this project are, for this account on this computer. */
export const ownFolder = (root, name) => path.join(keyFolder(), FOLDER, sha256(fs.realpathSync.native(root)).slice(0, 32), name);

const readOwn = (file) => { try { return JSON.parse(readInside(keyFolder(), file)); } catch { return null; } };
function writeOwn(file, value, options) {
  const base = keyFolder();
  if (!fs.existsSync(base)) fs.mkdirSync(base, { recursive: true, mode: 0o700 });
  writeIgnore(base);
  safeMkdir(base, path.dirname(file));
  safeWrite(base, file, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600, ...options });
}

const numbers = (dir, re) => { try { return fs.readdirSync(dir).map((f) => Number(re.exec(f)?.[1] ?? 0)); } catch (e) { if (e.code === 'ENOENT') return []; throw e; } };
/** The number the next run of a sheet will have. A run that started keeps its number, however it ended. */
export const nextNumber = (root, name) => Math.max(0, ...numbers(ownFolder(root, name), /^run-(\d+)\.json$/), ...numbers(sheetFolder(root, name), /^wrap-up-(\d+)\.json$/)) + 1;

const runFile = (root, { name, n }) => path.join(ownFolder(root, name), `run-${n}.json`);
export function readRun(root, run) {
  const id = parseRun(run);
  const doc = id && readOwn(runFile(root, id));
  return doc?.run === run && doc.sheet && doc.digest ? doc : null;
}
/** Throws EEXIST when the run was started before. A sign from before the start counts for nothing, so it goes. */
export function startRun(root, record) {
  writeOwn(runFile(root, parseRun(record.run)), record, { exclusive: true });
  removeSigns(root, record.run);
}
export const updateRun = (root, record) => writeOwn(runFile(root, parseRun(record.run)), record);

const settingsFile = (root, run) => { const { name, n } = parseRun(run); return path.join(ownFolder(root, name), `settings-${n}.json`); };
/** Writes the settings of a run and returns the file. */
export function writeSettings(root, run, settings) {
  writeOwn(settingsFile(root, run), settings);
  return settingsFile(root, run);
}
export const removeSettings = (root, run) => fs.rmSync(settingsFile(root, run), { force: true });

/** The signs of the plugin's own hooks, by which a run knows that they are there: hooks/run-proof.mjs looks for them. */
export const PLUGIN = 'the plugin started';
export const PROMPT = 'the session got its prompt';
const signFile = (root, run, what) => { const { name, n } = parseRun(run); return path.join(ownFolder(root, name), `signed-${n}-${sha256(what).slice(0, 32)}.json`); };
export const sign = (root, run, what) => writeOwn(signFile(root, run, what), { run, what });
export function signed(root, run, what) {
  const s = readOwn(signFile(root, run, what));
  return s?.run === run && s.what === what;
}
export function removeSigns(root, run) {
  const { name, n } = parseRun(run);
  const dir = ownFolder(root, name);
  for (const f of fs.readdirSync(dir)) if (f.startsWith(`signed-${n}-`)) fs.rmSync(path.join(dir, f), { force: true });
}

export function beat(root, run) {
  const { name } = parseRun(run);
  safeMkdir(root, sheetFolder(root, name));
  safeWrite(root, path.join(sheetFolder(root, name), 'heartbeat'), `${new Date().toISOString()}\n`);
}

const permissionFile = (root, run, hash, state) => path.join(ownFolder(root, parseRun(run).name), `${state}-${hash.slice(0, 32)}.json`);
const readPermission = (state) => (root, run, hash) => { const p = readOwn(permissionFile(root, run, hash, state)); return p?.run === run && p.sha256 === hash ? p : null; };
export const granted = readPermission('grant');
export const usedBy = readPermission('used');
/** `at` is the moment of the answer it belongs to: a later answer makes a new one. */
export const grant = (root, run, hash, at) => writeOwn(permissionFile(root, run, hash, 'grant'), { run, sha256: hash, at });

/** Use one permission. False when there is none to use: of two calls at the same time one gets it. */
export function spend(root, run, hash) {
  if (usedBy(root, run, hash)) return false;
  try { fs.renameSync(permissionFile(root, run, hash, 'grant'), permissionFile(root, run, hash, 'used')); return true; } catch (e) { if (e.code === 'ENOENT') return false; throw e; }
}

/** The call as a person will read it. A value that looks like a secret hides the whole of it. */
export function shownCall(tool, input) {
  const all = typeof input?.command === 'string' ? input.command : JSON.stringify(input ?? {});
  if (SECRETS.some((d) => holdsSecret(d, all))) return `${tool}, with a value that looks like a secret, so it is not shown`;
  return cut(clean(`${tool}: ${all}`), MAX_SHOWN);
}

export function heldRows(root) {
  const file = path.join(folder(root), 'held.jsonl');
  if (!fs.existsSync(file)) return { rows: [], damaged: 0 };
  const lines = (readInside(root, file) ?? '?').split('\n').filter((l) => l.trim());
  const rows = lines.flatMap((l) => { try { const r = JSON.parse(l); return typeof r?.id === 'string' && typeof r.shown === 'string' ? [r] : []; } catch { return []; } });
  return { rows, damaged: lines.length - rows.length };
}

/** Write down an action that waits. The same action, tried again in the same run, is one line. */
export function hold(root, { run, session, tool, input, cls, why }) {
  const id = `h-${sha256(canonical([run ?? session ?? null, tool, input ?? null])).slice(0, 16)}`;
  if (heldRows(root).rows.some((r) => r.id === id)) return id;
  safeMkdir(root, folder(root));
  safeAppend(root, path.join(folder(root), 'held.jsonl'), `${JSON.stringify({ id, at: new Date().toISOString(), run: run ?? null, session: session ?? null, class: cls, shown: shownCall(tool, input), why: cut(clean(why), 400) })}\n`);
  return id;
}

/** One line in the ledger of actions, the file emberdoor-business writes to as well. */
export function ledger(root, row) {
  const dir = path.join(stateBase(root), 'audit');
  safeMkdir(root, dir);
  safeAppend(root, path.join(dir, 'actions.jsonl'), `${JSON.stringify({ ts: new Date().toISOString(), ...row })}\n`);
}
