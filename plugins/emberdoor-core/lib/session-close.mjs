/**
 * What Emberdoor keeps when a session ends (ROADMAP M102), read from its own local events, with no model call:
 *
 *  - a recap: the ids and the counts of the session, `scratch/recaps/<session>.json`. It is built from a
 *    list of what may be in it, so a path, a command or a person's words have no way in. It is saved and
 *    never put in a session (decision D71): `emberdoor memory recap` prints it to whoever asks;
 *  - one candidate for each gate that was overridden in `learning.overrideSessions` different sessions.
 *    A rule overridden again and again does not fit the project, or its exception should be written down.
 */
import fs from 'node:fs';
import path from 'node:path';
import { paths } from './emberdoor.mjs';
import { BUILT_IN_GATES, readGateLog } from './gates-report.mjs';
import { ignoreScratch, putCandidate } from './candidate-store.mjs';
import { learningSettings } from './learning-settings.mjs';
import { STOP_REASONS } from './orchestration/stops.mjs';
import { runGit } from './safe-git.mjs';
import { readInside, safeWrite } from './safe-write.mjs';

const SESSION = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const GATE_COUNTS = { gate_blocked: 'blocked', gate_escalated: 'asked', gate_warned: 'warned', gate_override_used: 'overridden' };
const MAX_RECAPS = 200;
const MAX_COMMITS = 50;
const DAY = 86_400_000;

const parse = (lines) => lines.flatMap((line) => { try { const e = JSON.parse(line); return e && typeof e === 'object' ? [e] : []; } catch { return []; } });
const known = (gate) => (BUILT_IN_GATES.includes(gate) ? gate : null);
const plus = (counts, key) => ({ ...counts, [key]: (counts[key] ?? 0) + 1 });

/** The recap of `session`: `{ session, from, to, events, gates, subagents }`. Pure; takes only what it names. */
export function recapOf(events, session) {
  const own = events.filter((e) => e.session === session);
  const times = own.map((e) => e.ts).filter((t) => typeof t === 'string' && TIME.test(t)).sort();
  const gates = {};
  let subagents = { started: 0 };
  for (const e of own) {
    const column = Object.hasOwn(GATE_COUNTS, e.kind ?? '') ? GATE_COUNTS[e.kind] : null;
    if (column) { const gate = known(e.gate) ?? 'other'; gates[gate] = plus(gates[gate] ?? {}, column); }
    if (e.kind === 'subagent_start') subagents = plus(subagents, 'started');
    if (e.kind === 'subagent_return') subagents = plus(subagents, STOP_REASONS.includes(e.stopReason) ? e.stopReason : 'unknown');
  }
  return { session, from: times[0] ?? null, to: times.at(-1) ?? null, events: own.length, gates, subagents };
}

/** The ids of the commits made on this branch since `from`: also those of another session at the same time. */
function commitsSince(root, from) {
  if (!from) return [];
  try {
    return runGit(root, ['log', `--since=${from}`, `--max-count=${MAX_COMMITS}`, '--no-show-signature', '--format=%h'], { timeoutMs: 500 })
      .split('\n').filter((h) => /^[0-9a-f]{4,64}$/.test(h));
  } catch { return []; }
}

const recapsDir = (root) => path.join(paths(root).scratch, 'recaps');

export function listRecaps(root) {
  let names;
  try { names = fs.readdirSync(recapsDir(root)); } catch { return []; }
  return names.filter((n) => n.endsWith('.json') && SESSION.test(n.slice(0, -5))).flatMap((n) => {
    try { const r = JSON.parse(readInside(root, path.join(recapsDir(root), n)) ?? 'null'); return r?.session === n.slice(0, -5) ? [r] : []; } catch { return []; }
  }).sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
}

function saveRecap(root, events, session, days, now) {
  const recap = recapOf(events, session);
  if (!recap.events) return;
  ignoreScratch(root);
  safeWrite(root, path.join(recapsDir(root), `${session}.json`), `${JSON.stringify({ ...recap, commits: commitsSince(root, recap.from), savedAt: now.toISOString() }, null, 2)}\n`);
  const old = listRecaps(root).filter((r, i) => i >= MAX_RECAPS || !(now - Date.parse(r.savedAt) <= days * DAY));
  for (const r of old) fs.rmSync(path.join(recapsDir(root), `${r.session}.json`), { force: true });
}

/** `[{ gate, sessions, times }]`: the gates overridden in at least `minSessions` different sessions. */
export function overridePatterns(events, minSessions) {
  if (!(minSessions > 0)) return [];
  const byGate = new Map();
  for (const e of events) {
    // `none` and `other` are what the log holds when there was no usable session id: not one session.
    if (e.kind !== 'gate_override_used' || !known(e.gate) || !SESSION.test(e.session ?? '') || ['none', 'other'].includes(e.session)) continue;
    const g = byGate.get(e.gate) ?? { sessions: [], times: 0 };
    byGate.set(e.gate, { sessions: g.sessions.includes(e.session) ? g.sessions : [...g.sessions, e.session], times: g.times + 1 });
  }
  return [...byGate].filter(([, g]) => g.sessions.length >= minSessions).map(([gate, g]) => ({ gate, ...g }));
}

/** Save what the end of `session` leaves. The caller decides what a failure means; a log that cannot be read leaves nothing. */
export function closeSession(root, cfg, session, now = new Date()) {
  const settings = learningSettings(cfg);
  const log = readGateLog(root);
  if (!log.ok) return;
  const events = parse(log.lines);
  if (settings.sessionRecap && SESSION.test(session ?? '')) saveRecap(root, events, session, settings.recapDays, now);
  for (const p of overridePatterns(events, settings.overrideSessions)) {
    putCandidate(root, { id: `override-${p.gate.replace(/[^a-z0-9]+/g, '-')}`, kind: 'override-pattern', gate: p.gate, sessions: p.sessions, times: p.times, seenAt: now.toISOString() });
  }
}
