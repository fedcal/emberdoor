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
 *                   and a later one of the same type in the wave completed in fewer turns
 *
 * Every rate is printed with its two numbers. A run whose facts were not recorded is counted as such
 * and never as a success. Exit 0 measured, 1 usage, 2 could not measure.
 */
import { oneLine } from '../emberdoor.mjs';
import { readGateLog } from '../gates-report.mjs';
import { recordedEscapes } from './escapes.mjs';
import { INTERRUPTED, STOP_REASONS } from './stops.mjs';

const NAME = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const name = (v) => (typeof v === 'string' && NAME.test(v) ? v : null);
const whole = (v) => (Number.isInteger(v) && v >= 0 ? v : null);

function parseEvents(lines) {
  return lines.flatMap((line, order) => {
    let e;
    try { e = JSON.parse(line); } catch { return []; }
    // SubagentStop also fires, with an empty agent type, for the summary of a context compaction
    // (observed on 2.1.358). That is not a subagent anyone dispatched.
    return e && (e.kind === 'subagent_start' || e.kind === 'subagent_return') && e.agent && e.agent !== 'none' ? [{ ...e, order }] : [];
  });
}

const newEntry = (e) => ({
  agent: name(e.agent) ?? '(unnamed)', session: name(e.session), wave: null, returned: false, recorded: false, stopReason: null,
  durable: false, partial: false, turns: null, maxTurns: null, reasons: [], order: e.order,
});

function applyReturn(run, e) {
  const reason = STOP_REASONS.includes(e.stopReason) ? e.stopReason : null;
  const turns = whole(e.turns);
  return {
    ...run, returned: true, recorded: run.recorded || reason !== null, stopReason: reason ?? run.stopReason, order: e.order,
    reasons: reason ? [...run.reasons, reason] : run.reasons, turns: turns ?? run.turns, maxTurns: whole(e.maxTurns) ?? run.maxTurns,
    // A second return of the same agent does not undo what the first one had put on disk.
    durable: run.durable || e.artifactWritten === true, partial: e.handoff === 'partial', wave: name(e.wave) ?? run.wave,
  };
}

/** One entry per subagent, however often it was resumed. */
export function runsOf(lines) {
  const at = new Map();
  const runs = [];
  for (const e of parseEvents(lines)) {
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
/** Was the interrupted run `r` taken up again without starting over? */
const salvaged = (r, runs) => r.stopReason === 'completed'
  || (r.partial && runs.some((later) => later.order > r.order && later.agent === r.agent && later.wave === r.wave
    && later.stopReason === 'completed' && later.turns !== null && r.turns !== null && later.turns < r.turns));

function spread(runs) {
  const n = runs.map((r) => r.turns).filter((v) => v !== null).sort((a, b) => a - b);
  return n.length ? { median: n[Math.ceil(n.length / 2) - 1], p90: n[Math.ceil(n.length * 0.9) - 1], max: n.at(-1) } : null;
}

export function summariseWave(wave, runs) {
  const known = runs.filter((r) => r.recorded);
  const stopped = known.filter(wasInterrupted);
  return {
    wave, dispatched: runs.length, noReturn: runs.filter((r) => !r.returned).length, notRecorded: runs.filter((r) => r.returned && !r.recorded).length,
    ended: Object.fromEntries(STOP_REASONS.map((reason) => [reason, known.filter((r) => r.stopReason === reason).length])),
    durable: known.filter((r) => r.durable).length, turnLimit: known.filter((r) => r.reasons.includes('turn-limit')).length,
    interrupted: stopped.length, salvaged: stopped.filter((r) => salvaged(r, runs)).length, turns: spread(known),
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

const rate = (n, of) => (of ? `${n} of ${of} (${Math.round((100 * n) / of)}%)` : `${n} of ${of}`);

function renderWave(w) {
  return [
    `wave ${w.wave}: ${w.dispatched} subagent(s)`,
    `  durable output  ${rate(w.durable, w.dispatched)}`,
    `  turn limit      ${rate(w.turnLimit, w.dispatched)}`,
    `  salvage         ${w.interrupted ? rate(w.salvaged, w.interrupted) : 'nothing was interrupted'}`,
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
  const waves = [...new Set(runs.map((r) => r.wave))].map((w) => summariseWave(w, runs.filter((r) => r.wave === w)));
  const agents = turnsPerAgent(runs);
  if (json) return { code: 0, text: JSON.stringify({ status: 'measured', waves, agents, escapes }, null, 2) };
  return { code: 0, text: [...waves.flatMap(renderWave), 'turns per agent, for the last run of each subagent', ...agents.map(renderAgent), ...renderEscapes(escapes)].join('\n') };
}
