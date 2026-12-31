#!/usr/bin/env node
/**
 * SessionStart: the switch of the notice of a reserved act, in the action ledger (ROADMAP M112, REQ-CONS-ORG-037).
 *
 * A person switches the notice off in .emberdoor/engagement-rules.json, by hand, so no tool call shows it. When a session
 * starts, this hook compares that file with its own last row of class `setting`, and appends one row when they differ.
 * The row says when the change was seen: `ts` is not when it was made, and `agent` is null because who made it is not known.
 *
 * It records and never gates: it always ends with 0. When it cannot read the ledger or add its row it says so to the
 * person, when a session starts and not again after a compaction. The ledger is an audit trail, so it is never rotated:
 * the hook reads it from its end, a piece at a time, and gives up after 64 MB with no row found, the size at which the
 * record chain gives up too. It is silent, and writes nothing, when the ledger is switched off (`business.actionLedger:
 * false`, or `enforcement: "off"`), when the project has no state folder, and when the rules cannot be read. A change made
 * and undone between two sessions is not seen.
 *
 * Node standard library only, and no import from emberdoor-core: a plugin may be installed without its siblings.
 */

import fs from 'node:fs';
import path from 'node:path';

import { checkWritable, readPlain, safeAppend } from './safe-write.mjs';
import { hasState, stateBase, stateFiles } from './state-folders.mjs';

const KEY = 'boundaryNotice';
const PREFIX = `${KEY}: `;
const PIECE = 1024 * 1024;
const MAX_SEARCH = 64 * PIECE;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function projectRoot(from) {
  for (let dir = from; ; dir = path.dirname(dir)) {
    if (hasState(dir) || fs.existsSync(path.join(dir, '.git'))) return dir;
    if (path.dirname(dir) === dir) return from;
  }
}

/** The same rule as action-ledger.mjs: the ledger is off when every configuration of the project says so. */
function silenced(root) {
  return stateFiles(root, 'config.json').every((file) => {
    let cfg = {};
    try { cfg = JSON.parse(readPlain(file)); } catch { /* no configuration switches nothing off */ }
    return isObject(cfg) && (cfg.enforcement === 'off' || (isObject(cfg.business) && cfg.business.actionLedger === false));
  });
}

/** `on` or `off`; null when the file does not say. With no file it is on, as shipped. */
function current(file) {
  if (!fs.existsSync(file)) return 'on';
  const rules = JSON.parse(readPlain(file).replace(/^\uFEFF/, ''));
  if (!isObject(rules)) return null;
  const value = rules[KEY] ?? 'on';
  return ['on', 'off'].includes(value) ? value : null;
}

/** The rows about the switch in some whole lines, oldest first. */
const settings = (bytes) => bytes.toString('utf8').split('\n').filter((l) => l.includes(PREFIX))
  .flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } })
  .filter((r) => r?.class === 'setting' && String(r.action).startsWith(PREFIX));

/** The value in the last row about it; `on` when there is none. Throws when the ledger cannot be searched. */
function recorded(root, file) {
  checkWritable(root, file); // a link, a pipe or a folder in its place is refused here, before it is opened
  if (!fs.existsSync(file)) return 'on';
  const fd = fs.openSync(file, 'r');
  try {
    const { size } = fs.fstatSync(fd);
    let rest = Buffer.alloc(0); // the end of a line whose beginning is in the piece before
    for (let end = size; end > 0;) {
      if (size - end >= MAX_SEARCH) throw new Error(`its last ${MAX_SEARCH / PIECE} MB hold no row about it, and the rest was not read`);
      const from = Math.max(0, end - PIECE);
      const piece = Buffer.alloc(end - from);
      const got = fs.readSync(fd, piece, 0, piece.length, from);
      const bytes = Buffer.concat([piece.subarray(0, got), rest]);
      const cut = from === 0 ? 0 : bytes.indexOf('\n') + 1;
      const found = settings(bytes.subarray(cut)).at(-1);
      if (found) return found.action.slice(PREFIX.length);
      rest = bytes.subarray(0, cut);
      end = from;
    }
    return 'on';
  } finally { fs.closeSync(fd); }
}

/** After a compaction the session is the same one, and the person has been told. */
function sameSession() {
  try { return JSON.parse(fs.readFileSync(0, 'utf8')).source === 'compact'; } catch { return false; }
}

function record(root) {
  const base = stateBase(root);
  const rules = path.join(base, 'engagement-rules.json');
  const ledger = path.join(base, 'audit', 'actions.jsonl');
  const named = (file) => path.relative(root, file).split(path.sep).join('/');
  const value = current(rules);
  if (value === null) return;
  try {
    if (value === recorded(root, ledger)) return;
    const row = { ts: new Date().toISOString(), agent: null, agentId: null, sessionId: null, class: 'setting', tool: 'SessionStart', action: `${PREFIX}${value}`, target: named(rules), permissionMode: null, outcome: 'ok', authorisedBy: null };
    safeAppend(root, ledger, `${JSON.stringify(row)}\n`);
  } catch (err) {
    if (sameSession()) return;
    const systemMessage = `Emberdoor could not check or record the switch of the notice of reserved acts in ${named(ledger)}: ${err.message}. ${named(rules)} says ${value}, and the ledger may not show it.`;
    process.stdout.write(JSON.stringify({ systemMessage }));
  }
}

try {
  const root = projectRoot(path.resolve(process.env.CLAUDE_PROJECT_DIR || process.cwd()));
  if (hasState(root) && !silenced(root)) record(root);
} catch {
  // Rules that cannot be read say nothing about the switch, and must not disturb the start of a session.
}
process.exitCode = 0;
