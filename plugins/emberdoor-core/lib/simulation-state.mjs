/**
 * Is there a simulation result for the control path as it is now (ROADMAP M134, REQ-CONS-IND-052)? Node standard library only.
 *
 * `emberdoor robotics simulate` writes <state>/robotics/simulation.json with the digest of every file under
 * robotics.hardwarePaths. Comparing digests needs no clock and no git: a file that changed, came or went is named.
 *
 *   controlFiles(root, globs)      { files: { "<path>": "<sha256>" }, problem }
 *   simulationState(root, cfg)     { state, line, changed, result }
 *       state: not-configured | none | unreadable | failed | stale | current
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { confineTarget, matchFiles } from './check-kinds.mjs';
import { readJson } from './industry.mjs';
import { stateBase } from './state-folders.mjs';
import { shown } from './write-rules.mjs';

const MAX_FILES = 3000;
const MAX_BYTES = 40_000_000;
export const RESULT = ['robotics', 'simulation.json'];
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const asGlob = (p) => (/[*?{]/.test(p) || /\.[a-z0-9]+$/i.test(p) ? p : `${p.replace(/\/+$/, '')}/**`);

export function controlFiles(root, globs) {
  const names = new Set();
  for (const g of globs) {
    const target = confineTarget(asGlob(String(g)).replace(/^\.\//, ''));
    if (!target) return { files: {}, problem: `robotics.hardwarePaths: "${shown(g)}" is not a path inside the project` };
    const found = matchFiles(root, target);
    if (found.overflow || found.rootMissing) return { files: {}, problem: 'the folders of the control path hold too many files to compare' };
    for (const f of found.files) names.add(f);
  }
  if (!names.size) return { files: {}, problem: 'robotics.hardwarePaths matches no file' };
  if (names.size > MAX_FILES) return { files: {}, problem: `robotics.hardwarePaths matches ${names.size} files, more than the ${MAX_FILES} a gate can compare` };
  let bytes = 0;
  const files = {};
  for (const f of [...names].sort()) {
    try {
      const data = fs.readFileSync(path.join(root, ...f.split('/')));
      bytes += data.length;
      if (bytes > MAX_BYTES) return { files: {}, problem: 'the files of the control path are too large to compare' };
      files[f] = crypto.createHash('sha256').update(data).digest('hex');
    } catch (e) { return { files: {}, problem: `${shown(f)} cannot be read (${e.code})` }; }
  }
  return { files, problem: null };
}

const list = (names) => `${names.slice(0, 5).map((n) => shown(n)).join(', ')}${names.length > 5 ? ` and ${names.length - 5} more` : ''}`;
const day = (r) => String(r.finishedAt ?? '').slice(0, 10) || 'an unknown day';

export function simulationState(root, cfg) {
  const paths = cfg?.robotics?.hardwarePaths;
  if (!Array.isArray(paths) || !paths.length) return { state: 'not-configured', line: null, changed: [], result: null };
  const file = path.join(stateBase(root), ...RESULT);
  const { value: result, problem } = readJson(root, file);
  if (problem) return { state: 'unreadable', line: 'The last simulation result cannot be read, so there is no current one.', changed: [], result: null };
  if (result === null) return { state: 'none', line: 'No simulation result exists for this project.', changed: [], result: null };
  const good = isObject(result) && isObject(result.files) && ['scenarios', 'passed', 'failed'].every((k) => Number.isInteger(result[k]) && result[k] >= 0);
  if (!good) return { state: 'unreadable', line: 'The last simulation result is not one Emberdoor wrote, so there is no current one.', changed: [], result: null };
  const at = result.commit ? `at ${shown(String(result.commit).slice(0, 12))}` : `on ${shown(day(result))}`;
  const now = controlFiles(root, paths);
  if (now.problem) return { state: 'unreadable', line: `Whether the last simulation result is current could not be measured: ${now.problem}.`, changed: [], result };
  const names = new Set([...Object.keys(now.files), ...Object.keys(result.files)]);
  const changed = [...names].filter((f) => now.files[f] !== result.files[f]).sort();
  if (changed.length) return { state: 'stale', line: `No current simulation result: ${list(changed)} changed after the last one (${shown(day(result))}).`, changed, result };
  if (result.scenarios === 0 || result.failed > 0 || result.passed !== result.scenarios) return { state: 'failed', line: `The last simulation did not pass: ${result.passed} of ${result.scenarios} scenarios ${at}.`, changed: [], result };
  return { state: 'current', line: `Scenarios passed: ${result.passed} of ${result.scenarios} ${at}. This says nothing about the hardware.`, changed: [], result };
}
