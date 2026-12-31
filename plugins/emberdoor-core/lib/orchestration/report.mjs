/**
 * `emberdoor orchestration report` (ROADMAP M101): of the subagents a wave sent out, how many left
 * their work on disk, how many were stopped at their turn limit, and how much of the interrupted
 * work was taken up again.
 *
 * It reads the local metrics log: `subagent_start` (hooks/lateral-inject.mjs) and `subagent_return`
 * (hooks/subagent-firewall.mjs, hooks/subagent-ledger.mjs). The three rates are those of the
 * benchmark of 2026-12-08, §4.3:
 *
 *   durable output  subagents that left a commit or an accepted blackboard artifact / dispatched
 *   turn limit      subagents stopped at their turn limit at least once / dispatched
 *   salvage         interrupted subagents whose work was taken up without starting over / interrupted:
 *                   the same subagent was sent a message and completed, or it left a `partial` handoff
 *                   and a later one of the same type in the wave completed in fewer turns. And all the
 *                   work is there today: each commit on a branch, by its id or by its content (work.mjs), and
 *                   each artifact on the blackboard. A part of it, nothing left on disk, gone since: said apart
 *
 * A run of which nobody can tell whether, or what, it committed is counted, said, and left out of the percentage.
 *
 * What came first is read from the moment of each stop, not from the order of the log, which has them
 * as they were recorded.
 *
 * Every rate is printed with its two numbers. A run whose facts were not recorded is counted as such
 * and never as a success. Exit 0 measured, 1 usage, 2 could not measure.
 */
import fs from 'node:fs';
import path from 'node:path';
import { oneLine, paths } from '../emberdoor.mjs';
import { readGateLog } from '../gates-report.mjs';
import { realInside } from '../safe-write.mjs';
import { recordedEscapes } from './escapes.mjs';
import { INTERRUPTED, STOP_REASONS } from './stops.mjs';
import { KEEP_COMMITS } from './run.mjs';
import { startOf, stateOfCommit } from './work.mjs';

const NAME = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const name = (v) => (typeof v === 'string' && NAME.test(v) ? v : null);
const whole = (v) => (Number.isInteger(v) && v >= 0 ? v : null);

function parseEvents(lines) {
  return lines.flatMap((line, order) => {
    let e;
    try { e = JSON.parse(line); } catch { return []; }
    // SubagentStop also fires, with an empty agent type, for the summary of a context compaction
    // (observed on 2.1.358). That is not a subagent anyone dispatched.
    if (!e || (e.kind !== 'subagent_start' && e.kind !== 'subagent_return') || !e.agent || e.agent === 'none') return [];
    const time = [e.at, e.ts].map((t) => (typeof t === 'string' ? Date.parse(t) : NaN)).find(Number.isFinite) ?? null;
    return [{ ...e, order, time }];
  });
}

/** Earlier by its moment; an event with none, from an older log, keeps the place it was recorded in. */
const byMoment = (a, b) => (a.time !== null && b.time !== null && a.time !== b.time ? a.time - b.time : a.order - b.order);

const COMMIT = /^[0-9a-f]{7,64}$/;
const ARTIFACT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const listOf = (v, shape) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && shape.test(x)).slice(0, KEEP_COMMITS) : []);

const newEntry = (e) => ({
  agent: name(e.agent) ?? '(unnamed)', id: name(e.agentId), session: name(e.session), wave: null, returned: false, recorded: false, stopReason: null,
  durable: false, partial: false, turns: null, maxTurns: null, reasons: [], order: e.order, time: e.time,
  stop: null, finished: false, undecided: false, commits: [], artifacts: [],
});

function applyReturn(run, e) {
  const reason = STOP_REASONS.includes(e.stopReason) ? e.stopReason : null;
  const turns = whole(e.turns);
  const interrupted = INTERRUPTED.has(reason);
  // Each event covers the whole run up to its moment, so the last one says what was committed.
  const undecided = reason === null ? run.undecided : typeof e.artifactWritten !== 'boolean' || e.commitsKnown === false;
  const commits = listOf(e.commits, COMMIT);
  return {
    ...run, returned: true, recorded: run.recorded || reason !== null, stopReason: reason ?? run.stopReason, order: e.order, time: e.time,
    ...(interrupted && { stop: { order: e.order, time: e.time } }), finished: reason === 'completed' || (interrupted ? e.later === 'completed' : run.finished),
    undecided, commits: undecided || reason === null ? [...new Set([...run.commits, ...commits])] : commits, artifacts: [...new Set([...run.artifacts, ...listOf(e.artifacts, ARTIFACT)])],
    reasons: reason ? [...run.reasons, reason] : run.reasons, turns: turns ?? run.turns, maxTurns: whole(e.maxTurns) ?? run.maxTurns,
    // A second return of the same agent does not undo what the first one had put on disk.
    durable: run.durable || e.artifactWritten === true, partial: e.handoff === undefined ? run.partial : e.handoff === 'partial', wave: name(e.wave) ?? run.wave,
  };
}

/** One entry per subagent, however often it was resumed. */
export function runsOf(lines) {
  const at = new Map();
  const runs = [];
  for (const e of parseEvents(lines).sort(byMoment)) {
    const id = name(e.agentId);
    let i = id ? at.get(id) : undefined;
    if (i === undefined) {
      i = runs.push(newEntry(e)) - 1;
      if (id) at.set(id, i);
    }
    if (e.kind === 'subagent_return') runs[i] = applyReturn(runs[i], e);
  }
  // A subagent that wrote nothing to the blackboard names no wave. It belongs to the wave of its
  // session when the session worked on exactly one, and otherwise to the session itself.
  const waves = new Map();
  for (const r of runs) if (r.wave && r.session) waves.set(r.session, new Set([...(waves.get(r.session) ?? []), r.wave]));
  return runs.map((r) => {
    const own = r.session ? [...(waves.get(r.session) ?? [])] : [];
    return { ...r, wave: r.wave ?? (own.length === 1 ? own[0] : `session ${r.session ? r.session.slice(0, 8) : 'not recorded'}`) };
  });
}

const wasInterrupted = (r) => r.reasons.some((x) => INTERRUPTED.has(x));
/** Was the interrupted run `r` taken up again without starting over, and finished? */
const takenUp = (r, runs) => r.finished
  || (r.partial && runs.some((later) => later !== r && byMoment(later, r.stop) > 0 && later.agent === r.agent && later.wave === r.wave
    && later.finished && later.turns !== null && r.turns !== null && later.turns < r.turns));

/**
 * `(run) => { state, saved, of }`: is the work of this run in `root` now? `state` is `there`, `part` (`saved` of its
 * `of` commits and artifacts), `gone`, `nothing`, or `unknown`: nobody can tell what the agent committed, or whether
 * one of its commits is inside another (work.mjs).
 */
export function workIn(root) {
  const stored = (name) => { const file = path.join(paths(root).blackboard, `${name}.json`); return fs.existsSync(file) && realInside(root, file) !== null; };
  return (r) => {
    if (r.undecided) return { state: 'unknown' };
    const start = r.commits.length ? startOf(root, { session_id: r.session, agent_id: r.id }) : null;
    const each = [...r.artifacts.map((a) => (stored(a) ? 'there' : 'gone')), ...r.commits.map((id) => stateOfCommit(root, id, start))].filter((x) => x !== 'empty');
    if (!each.length) return { state: r.durable ? 'unknown' : 'nothing' };
    if (each.includes('unknown')) return { state: 'unknown' };
    const saved = each.filter((x) => x === 'there').length;
    return { state: saved === each.length ? 'there' : saved ? 'part' : 'gone', saved, of: each.length };
  };
}

function spread(runs) {
  const n = runs.map((r) => r.turns).filter((v) => v !== null).sort((a, b) => a - b);
  return n.length ? { median: n[Math.ceil(n.length / 2) - 1], p90: n[Math.ceil(n.length * 0.9) - 1], max: n.at(-1) } : null;
}

export function summariseWave(wave, runs, workOf) {
  const known = runs.filter((r) => r.recorded);
  const stopped = known.filter(wasInterrupted);
  const works = stopped.filter((r) => takenUp(r, runs)).map(workOf);
  const worksThat = (state) => works.filter((w) => w.state === state).length;
  const parts = works.filter((w) => w.state === 'part');
  const sum = (key) => parts.reduce((n, w) => n + w[key], 0);
  return {
    wave, dispatched: runs.length, noReturn: runs.filter((r) => !r.returned).length, notRecorded: runs.filter((r) => r.returned && !r.recorded).length,
    ended: Object.fromEntries(STOP_REASONS.map((reason) => [reason, known.filter((r) => r.stopReason === reason).length])),
    durable: known.filter((r) => r.durable).length, durableNotKnown: known.filter((r) => !r.durable && r.undecided).length, turnLimit: known.filter((r) => r.reasons.includes('turn-limit')).length,
    interrupted: stopped.length, salvaged: worksThat('there'),
    partly: parts.length, partlySaved: sum('saved'), partlyOf: sum('of'), lost: worksThat('gone'), nothingLeft: worksThat('nothing'), notChecked: worksThat('unknown'), turns: spread(known),
  };
}

/** Turns per agent beside the limit it ran with: the figures a turn budget is justified by. */
export function turnsPerAgent(runs) {
  return [...new Set(runs.map((r) => r.agent))].sort().flatMap((agent) => {
    const own = runs.filter((r) => r.agent === agent && r.recorded);
    const turns = spread(own);
    const caps = own.map((r) => r.maxTurns).filter((v) => v !== null);
    return turns ? [{ agent, runs: own.length, ...turns, maxTurns: caps.at(-1) ?? null, turnLimit: own.filter((r) => r.reasons.includes('turn-limit')).length }] : [];
  });
}

const leftOut = (n) => (n ? `; ${n} not known and left out` : '');
const rate = (n, of) => (of ? `${n} of ${of} (${Math.round((100 * n) / of)}%)` : `${n} of ${of}`);

function renderWave(w) {
  return [
    `wave ${w.wave}: ${w.dispatched} subagent(s)`,
    `  durable output  ${rate(w.durable, w.dispatched - w.durableNotKnown)}${leftOut(w.durableNotKnown)}`,
    `  turn limit      ${rate(w.turnLimit, w.dispatched)}`,
    `  salvage         ${w.interrupted ? `${rate(w.salvaged, w.interrupted - w.notChecked)}${leftOut(w.notChecked)}` : 'nothing was interrupted'}`,
    ...(w.partly ? [`                  ${w.partly} more finished after the stop with a part of its work: ${w.partlySaved} of ${w.partlyOf} commits and artifacts are there`] : []),
    ...(w.lost ? [`                  ${w.lost} more finished after the stop, but its commit or artifact is not there any more`] : []),
    ...(w.nothingLeft ? [`                  ${w.nothingLeft} more finished after the stop and left nothing of its own on disk`] : []),
    ...(w.notChecked ? [`                  ${w.notChecked} more finished after the stop; whether its work is there is not known`] : []),
    `  ended           ${STOP_REASONS.map((reason) => `${reason} ${w.ended[reason]}`).join(', ')}`,
    ...(w.noReturn ? [`  no return       ${w.noReturn}: still running, or stopped with no notice yet`] : []),
    ...(w.notRecorded ? [`  not recorded    ${w.notRecorded}: returned before this version kept the reason`] : []),
    ...(w.turns ? [`  turns           median ${w.turns.median}, p90 ${w.turns.p90}, most ${w.turns.max}`] : []),
    '',
  ];
}

const renderAgent = (a) => `  ${a.agent}: ${a.runs} run(s), median ${a.median}, p90 ${a.p90}, most ${a.max}, limit ${a.maxTurns ?? 'none found'}, stopped at it ${a.turnLimit}`;

const renderEscapes = (escapes) => (escapes.length
  ? ['', `files changed outside a worktree: ${escapes.length}`, ...escapes.map((e) => `  ${e.agent || '(unnamed)'}, worktree ${e.worktree}, changed ${e.file}`)] : []);

/**
 * `{ code, text }`: the report on `root`'s log, for one wave when `wave` names it. The files changed
 * outside a worktree are those of every session still kept, and are printed also when no rate can be.
 */
export function orchestrationReport(root, { wave = null, json = false } = {}) {
  const escapes = recordedEscapes(root).map((e) => Object.fromEntries(Object.entries(e).map(([k, v]) => [k, oneLine(v)])));
  const unmeasured = (reason) => ({
    code: 2,
    text: json ? JSON.stringify({ status: 'could-not-measure', reason, escapes }) : [`could-not-measure: ${reason}`, ...renderEscapes(escapes)].join('\n'),
  });
  const log = readGateLog(root);
  if (!log.ok) return unmeasured(log.reason === 'no-log' ? 'this project has no metrics log' : 'the metrics log cannot be read whole');
  const runs = runsOf(log.lines).filter((r) => wave === null || r.wave === wave);
  if (!runs.length) return unmeasured(wave === null ? 'no subagent is in the metrics log' : 'no subagent of that wave is in the metrics log');
  if (!runs.some((r) => r.recorded)) return unmeasured(`${runs.length} subagent(s) are in the log, and none has a recorded reason for stopping`);
  const workOf = workIn(root);
  const waves = [...new Set(runs.map((r) => r.wave))].map((w) => summariseWave(w, runs.filter((r) => r.wave === w), workOf));
  const agents = turnsPerAgent(runs);
  if (json) return { code: 0, text: JSON.stringify({ status: 'measured', waves, agents, escapes }, null, 2) };
  return { code: 0, text: [...waves.flatMap(renderWave), 'turns per agent, for the last run of each subagent', ...agents.map(renderAgent), ...renderEscapes(escapes)].join('\n') };
}
