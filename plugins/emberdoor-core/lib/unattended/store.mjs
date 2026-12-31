/**
 * What a run with nobody present leaves on disk (ROADMAP M136), under `unattended/` in the state folder:
 *   <sheet>/run-<n>.json          started once, with the sheet as it was then
 *   <sheet>/used-<n>-<hash>.json  one permission, spent
 *   <sheet>/heartbeat             touched at every tool call
 *   <sheet>/wrap-up-<n>.json      what the run did
 *   held.jsonl                    every action that waits for a person
 * An agent's write to any of them is refused (lib/unattended/gate.mjs).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { clean, cut } from '../printable.mjs';
import { readInside, safeAppend, safeMkdir, safeWrite } from '../safe-write.mjs';
import { SECRETS, holdsSecret } from '../secrets.mjs';
import { stateBase } from '../state-folders.mjs';
import { RUN_ID } from './presence.mjs';

export const FOLDER = 'unattended';
const MAX_SHOWN = 600;
export const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');
/** One text for one value, whatever the order of its keys. */
export const canonical = (v) => JSON.stringify(v, (_k, x) => (x !== null && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

export const folder = (root) => path.join(stateBase(root), FOLDER);
export const sheetFolder = (root, name) => path.join(folder(root), name);
export const parseRun = (run) => { const m = RUN_ID.exec(run ?? ''); return m && { name: m[1], n: Number(m[2]) }; };
const readJson = (root, file) => { try { return JSON.parse(readInside(root, file)); } catch { return null; } };

/** The number the next run of a sheet will have. A run that started keeps its number, however it ended. */
export function nextNumber(root, name) {
  let names = [];
  try { names = fs.readdirSync(sheetFolder(root, name)); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  return Math.max(0, ...names.map((f) => Number(/^run-(\d+)\.json$/.exec(f)?.[1] ?? 0))) + 1;
}

export const runFile = (root, { name, n }) => path.join(sheetFolder(root, name), `run-${n}.json`);
export function readRun(root, run) {
  const id = parseRun(run);
  const doc = id && readJson(root, runFile(root, id));
  return doc?.run === run && doc.sheet ? doc : null;
}

/** Throws EEXIST when the run was started before. */
export function startRun(root, record) {
  const id = parseRun(record.run);
  safeMkdir(root, sheetFolder(root, id.name));
  safeWrite(root, runFile(root, id), `${JSON.stringify(record, null, 2)}\n`, { exclusive: true });
}

export function beat(root, run) {
  const id = parseRun(run);
  if (!id) return;
  safeMkdir(root, sheetFolder(root, id.name));
  safeWrite(root, path.join(sheetFolder(root, id.name), 'heartbeat'), `${new Date().toISOString()}\n`);
}

const usedFile = (root, run, hash) => { const { name, n } = parseRun(run); return path.join(sheetFolder(root, name), `used-${n}-${hash.slice(0, 32)}.json`); };
export const usedBy = (root, run, hash) => readJson(root, usedFile(root, run, hash));

/** Spend one permission. False when it was spent before: of two calls at the same time one gets it. */
export function spend(root, run, hash, row) {
  try {
    safeWrite(root, usedFile(root, run, hash), `${JSON.stringify(row)}\n`, { exclusive: true });
    return true;
  } catch (e) { if (e.code === 'EEXIST') return false; throw e; }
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
