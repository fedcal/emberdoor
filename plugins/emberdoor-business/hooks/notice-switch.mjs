#!/usr/bin/env node
/**
 * SessionStart: the switch of the notice of a reserved act, in the action ledger (ROADMAP M112, REQ-CONS-ORG-037).
 *
 * A person switches the notice off in .emberdoor/engagement-rules.json, by hand, so no tool call shows it. When a session
 * starts, this hook compares that file with its own last row of class `setting`, and appends one row when they differ.
 * The row says when the change was seen: `ts` is not when it was made, and `agent` is null because who made it is not known.
 *
 * It records and never gates: it prints nothing and always ends with 0. It writes nothing when the ledger is switched off
 * (`business.actionLedger: false`, or `enforcement: "off"`), when the project has no state folder, and when the rules cannot
 * be read. A change made and undone between two sessions is not seen.
 *
 * Node standard library only, and no import from emberdoor-core: a plugin may be installed without its siblings. It does not
 * read its input: the folder of the project is in the environment.
 */

import fs from 'node:fs';
import path from 'node:path';

import { readPlain, safeAppend } from './safe-write.mjs';
import { hasState, stateBase, stateFiles } from './state-folders.mjs';

const KEY = 'boundaryNotice';
const PREFIX = `${KEY}: `;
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

/** The value in the last row about it; `on` when there is none. */
function recorded(file) {
  if (!fs.existsSync(file)) return 'on';
  const mine = readPlain(file).split('\n').filter((l) => l.includes(PREFIX)).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
  return mine.findLast((r) => r.class === 'setting' && String(r.action).startsWith(PREFIX))?.action.slice(PREFIX.length) ?? 'on';
}

try {
  const root = projectRoot(path.resolve(process.env.CLAUDE_PROJECT_DIR || process.cwd()));
  if (hasState(root) && !silenced(root)) {
    const base = stateBase(root);
    const rules = path.join(base, 'engagement-rules.json');
    const ledger = path.join(base, 'audit', 'actions.jsonl');
    const value = current(rules);
    if (value !== null && value !== recorded(ledger)) {
      const target = path.relative(root, rules).split(path.sep).join('/');
      const row = { ts: new Date().toISOString(), agent: null, agentId: null, sessionId: null, class: 'setting', tool: 'SessionStart', action: `${PREFIX}${value}`, target, permissionMode: null, outcome: 'ok', authorisedBy: null };
      safeAppend(root, ledger, `${JSON.stringify(row)}\n`);
    }
  }
} catch {
  // Silent, as the ledger is: a file that cannot be read or written must not disturb the start of a session.
}
process.exitCode = 0;
