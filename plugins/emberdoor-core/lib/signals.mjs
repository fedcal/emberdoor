/**
 * signal.v1 (ROADMAP M15, §4.2): the rules its schema cannot express, and what is still pending.
 *
 *   signalProblems(signal)                        one signal: evidence, analogy, what each outcome needs.
 *   signalListProblems(signals)                   the list of one agent: at most MAX_SIGNALS, no id twice.
 *   signalWriteProblems(agent, signals, file)     a write: its own name, and no signal lost.
 *   signalState(root)                             every signal on the blackboard, and the pending ones.
 *
 * One agent has one file per wave, `<agent>.signals.json`, and a write replaces it. So a write that
 * leaves out a signal already there is refused: a fourth one sent on its own would otherwise pass
 * the limit and erase the first three. The disposition is added to the signal itself, by the agent that
 * runs the wave, with the same call. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { paths } from './emberdoor.mjs';
import { readInside, realInside } from './safe-write.mjs';
import { shown, shownJson } from './write-rules.mjs';

export const MAX_SIGNALS = 3;
export const SIGNALS_SUFFIX = '.signals';
const NEEDS = { dispatched: 'to', finding: 'ref', discarded: 'reason' };

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : [v]).filter(isObject);
/** `emberdoor-dev:spring-engineer.signals` and `spring-engineer` are one agent. */
const agentName = (v) => String(v ?? '').split(':').pop().replace(/\.signals$/, '');

export function signalProblems(signal) {
  if (!isObject(signal)) return ['a signal must be an object'];
  const problems = [];
  if (signal.basis === 'observed' && !(Array.isArray(signal.evidence) && signal.evidence.length)) {
    problems.push('basis "observed" needs at least one item of evidence; without one it is "inferred"');
  }
  const d = signal.disposition;
  if (!isObject(d)) return problems;
  const needed = Object.hasOwn(NEEDS, d.outcome) ? NEEDS[d.outcome] : null;
  if (needed && !d[needed]) problems.push(`disposition "${d.outcome}" needs "${needed}"`);
  if (signal.basis === 'analogy' && d.outcome === 'dispatched') {
    problems.push('a signal by analogy is never dispatched as it is: turn it into a finding with a failureScenario, or discard it');
  }
  if (d.by && agentName(d.by) === agentName(signal.producedBy)) problems.push('the sender cannot give its own signal a disposition');
  return problems;
}

export function signalListProblems(signals) {
  const problems = [];
  if (signals.length > MAX_SIGNALS) problems.push(`at most ${MAX_SIGNALS} signals for one agent in one wave, got ${signals.length}: keep those that matter most`);
  const ids = signals.map((s) => s?.id);
  for (const id of new Set(ids.filter((v, i) => ids.indexOf(v) !== i))) problems.push(`the id ${shownJson(id)} is used twice`);
  return problems;
}

/** Why `signals` may not be written as the file of `agent`; `current` is the text there now, or null. */
export function signalWriteProblems(agent, signals, current) {
  if (!String(agent).endsWith(SIGNALS_SUFFIX) || agent === SIGNALS_SUFFIX) {
    return [`signals are written under a name of their own, "${shown(agent)}${SIGNALS_SUFFIX}": under "${shown(agent)}" they would replace the artifact of that agent`];
  }
  let before = [];
  try { before = current === null ? [] : list(JSON.parse(current)); } catch { /* not a list anybody can lose */ }
  const kept = new Set(list(signals).map((s) => s.id));
  const lost = before.filter((s) => s.schema === 'signal.v1' && !kept.has(s.id)).map((s) => s.id);
  return lost.length ? [`this write would erase signals already sent in this wave (${lost.map(shown).join(', ')}): send the whole list, still at most ${MAX_SIGNALS}`] : [];
}

/** { read, pending: [{ wave, agent, id, urgency, suggestedOwner }], unread: [files] } */
export function signalState(root) {
  const out = { read: 0, pending: [], unread: [] };
  const { blackboard } = paths(root);
  if (!realInside(root, blackboard)) return out; // none yet, or a link that has its own line in doctor
  for (const dir of fs.readdirSync(blackboard, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    for (const name of fs.readdirSync(path.join(blackboard, dir.name)).filter((f) => f.endsWith('.json'))) {
      let doc;
      try { doc = JSON.parse(readInside(root, path.join(blackboard, dir.name, name)) ?? ''); } catch {
        if (name.endsWith(`${SIGNALS_SUFFIX}.json`)) out.unread.push(`${dir.name}/${name}`);
        continue;
      }
      for (const s of list(doc).filter((v) => v.schema === 'signal.v1')) {
        out.read += 1;
        // Half a disposition is none: the outcome counts only when the rules of the contract hold.
        if (isObject(s.disposition) && Object.hasOwn(NEEDS, s.disposition.outcome) && !signalProblems(s).length) continue;
        out.pending.push({ wave: dir.name, agent: agentName(s.producedBy), id: s.id, urgency: s.urgency, suggestedOwner: s.suggestedOwner });
      }
    }
  }
  return out;
}

/** The line of `emberdoor doctor`. A wave may still be running, so a pending signal is a note and not a failure. */
export function signalCheck(root) {
  let state;
  try { state = signalState(root); } catch (err) {
    return { status: 'cnm', label: `signals: could-not-measure — the blackboard cannot be read (${err.code ?? 'error'})` };
  }
  const { read, pending, unread } = state;
  const named = pending.map((s) => `${shown(s.wave)}/${shown(s.agent)} ${shown(s.id)} (${shown(s.urgency)}) for ${shown(s.suggestedOwner)}`);
  if (unread.length) return { status: 'cnm', label: `signals: could-not-measure — ${unread.length} file(s) of signals cannot be read`, detail: [...unread.map(shown), ...named].join('\n') };
  if (!read) return { status: 'ok', label: 'no signals on the blackboard (0 read)' };
  if (!pending.length) return { status: 'ok', label: `every signal has a disposition (${read} read, 0 pending)` };
  return { status: 'note', label: `${pending.length} of ${read} signals ${pending.length === 1 ? 'has' : 'have'} no disposition — dispatch each to its owner, turn it into a finding, or discard it with a reason`, detail: named.join('\n') };
}
