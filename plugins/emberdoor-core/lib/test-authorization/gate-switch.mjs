/**
 * The one way to turn the gate off, and the trail it leaves.
 *
 *   readSwitch(folders)      { disabled, reason, since, problem }; `folders` are the state folders that govern the project
 *   auditFile(base)          where every run of a listed program is written
 *   countDisabled(file)      how many runs were written while the gate was off
 *
 * `testAuthorizationGate: { "disabled": true, "reason": "…", "since": "YYYY-MM-DD" }` in config.json, for example for an exercise lab
 * on an isolated network. Without a reason the gate stays on. No level of enforcement, no entry of overrides.json, no other key
 * and no environment variable is read here, so none can turn it off. In nested projects every one must say it: a folder
 * planted below cannot.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isDay } from '../plain-values.mjs';

/** A reason is something a person can read: at least three letters, not a full stop or a character nobody sees. */
const text = (v) => (typeof v === 'string' && (v.match(/\p{L}/gu) ?? []).length >= 3 ? v.trim() : '');
const day = (v) => (isDay(v) ? v : 'a day nobody wrote');

export function readSwitch(folders) {
  const said = folders.map((base) => {
    try { return JSON.parse(fs.readFileSync(path.join(base, 'config.json'), 'utf8').replace(/^\uFEFF/, ''))?.testAuthorizationGate; } catch { return null; }
  });
  if (!said.some((s) => s?.disabled === true)) return { disabled: false, problem: null };
  const missing = said.find((s) => s?.disabled !== true || !text(s.reason));
  if (missing !== undefined || said.some((s) => s === undefined || s === null)) {
    return { disabled: false, problem: said.some((s) => s?.disabled === true && !text(s.reason)) ? 'testAuthorizationGate.disabled has no reason anybody can read, so the gate stays on' : 'only some of the nested projects turn the gate off, so it stays on' };
  }
  return { disabled: true, reason: text(said[0].reason), since: day(said[0].since), problem: null };
}

export const auditFile = (base) => path.join(base, 'audit', 'actions.jsonl');

/** Lines that are not JSON are counted apart: a number that hides them would say less than it seems. */
export function countDisabled(file) {
  let lines;
  try { lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean); } catch (e) { return e.code === 'ENOENT' ? { runs: 0, unread: 0 } : { runs: null, unread: null }; }
  const rows = lines.map((l) => { try { return JSON.parse(l); } catch { return null; } });
  return { runs: rows.filter((r) => r?.testAuthorizationGate === 'disabled').length, unread: rows.filter((r) => r === null).length };
}
