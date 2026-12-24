/**
 * `foundry orchestration report` (ROADMAP M101): how many subagents left their work on disk, how
 * many ran out of turns, and how much of the interrupted work was taken up again, per wave.
 *
 * It reads the local metrics log: `subagent_start` (hooks/lateral-inject.mjs) and `subagent_return`
 * (hooks/subagent-firewall.mjs). The rates are the ones of the benchmark of 2026-12-08, §4.3:
 *
 *   durable output  subagents that left a commit or an accepted blackboard artifact / dispatched
 *   turn limit      subagents that stopped with all their turns used / dispatched
 *   salvage         interrupted subagents that left a `partial` handoff and whose work the same
 *                   agent then completed in the same wave in fewer turns / interrupted
 *
 * Every rate is printed with its two numbers. A run whose facts were not recorded is counted as
 * such and never as a success. Exit 0 measured, 1 usage, 2 could not measure.
 */
import { readGateLog } from './gates-report.mjs';
import { STOP_REASONS } from './subagent-stop.mjs';

const USAGE = 'usage: foundry orchestration report [--wave <name>] [--json]';
const NAME = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const name = (v) => (typeof v === 'string' && NAME.test(v) ? v : null);
const INTERRUPTED = new Set(['turn-limit', 'error', 'unknown']);

function parseEvents(lines) {
  return lines.flatMap((line, order) => {
    let e;
    try { e = JSON.parse(line); } catch { return []; }
    // SubagentStop also fires, with an empty agent type, for the summary of a context compaction
    // (AUTHORING.md §1.5). That is not a subagent anyone dispatched.
    return e && (e.kind === 'subagent_start' || e.kind === 'subagent_return') && e.agent ? [{ ...e, order }] : [];
  });
}

/** One entry per subagent. A resumed subagent returns more than once: its last return counts. */
export function runsOf(lines) {
  const byId = new Map();
  const runs = [];
  for (const e of parseEvents(lines)) {
    const id = name(e.agentId);
    let run = id ? byId.get(id) : null;
    if (!run) {
      run = { agent: name(e.agent) ?? '(unnamed)', session: name(e.session), wave: null, returned: false, recorded: false, order: e.order };
      runs.push(run);
      if (id) byId.set(id, run);
    }
    if (e.kind !== 'subagent_return') continue;
    Object.assign(run, {
      returned: true, recorded: STOP_REASONS.includes(e.stopReason), stopReason: e.stopReason, order: e.order,
      turns: Number.isInteger(e.turns) ? e.turns : null, maxTurns: Number.isInteger(e.maxTurns) ? e.maxTurns : null,
      durable: run.durable === true || e.artifactWritten === true, partial: e.handoff === 'partial', wave: name(e.wave) ?? run.wave,
    });
  }
  // A subagent that wrote nothing to the blackboard names no wave. It belongs to the wave of its
  // session when the session worked on exactly one, and otherwise to the session itself.
  const waves = new Map();
  for (const r of runs) if (r.wave && r.session) waves.set(r.session, (waves.get(r.session) ?? new Set()).add(r.wave));
  return runs.map((r) => {
    const own = r.session ? [...(waves.get(r.session) ?? [])] : [];
    return { ...r, wave: r.wave ?? (own.length === 1 ? own[0] : `session ${r.session ? r.session.slice(0, 8) : 'not recorded'}`) };
  });
}

/** Was the interrupted run `r` taken up again without starting over? */
const salvaged = (r, runs) => r.partial && runs.some((later) => later.order > r.order && later.agent === r.agent && later.wave === r.wave
  && later.stopReason === 'completed' && later.turns !== null && r.turns !== null && later.turns < r.turns);

export function summariseWave(wave, runs) {
  const known = runs.filter((r) => r.recorded);
  const stopped = known.filter((r) => INTERRUPTED.has(r.stopReason));
  const count = (reason) => known.filter((r) => r.stopReason === reason).length;
  const turns = known.map((r) => r.turns).filter((t) => t !== null).sort((a, b) => a - b);
  return {
    wave, dispatched: runs.length, noReturn: runs.filter((r) => !r.returned).length, notRecorded: runs.filter((r) => r.returned && !r.recorded).length,
    completed: count('completed'), turnLimit: count('turn-limit'), error: count('error'), unknown: count('unknown'),
    durable: known.filter((r) => r.durable).length, interrupted: stopped.length, salvaged: stopped.filter((r) => salvaged(r, runs)).length,
    turns: turns.length ? { median: turns[Math.ceil(turns.length / 2) - 1], p90: turns[Math.ceil(turns.length * 0.9) - 1], max: turns.at(-1) } : null,
  };
}

/** Turns used against the declared limit, per agent: what a limit is judged by. */
export function budgetsOf(runs) {
  const agents = [...new Set(runs.map((r) => r.agent))].sort();
  return agents.map((agent) => {
    const own = runs.filter((r) => r.agent === agent && r.recorded && r.turns !== null);
    const turns = own.map((r) => r.turns).sort((a, b) => a - b);
    return { agent, runs: own.length, p90: turns[Math.ceil(turns.length * 0.9) - 1] ?? null, max: turns.at(-1) ?? null, maxTurns: own.at(-1)?.maxTurns ?? null, atLimit: own.filter((r) => r.stopReason === 'turn-limit').length };
  }).filter((b) => b.runs);
}

const rate = (n, of) => (of ? `${n} of ${of} (${Math.round((100 * n) / of)}%)` : `${n} of ${of}`);

function render(waves, budgets) {
  const lines = waves.flatMap((w) => [
    `wave ${w.wave}: ${w.dispatched} subagent(s)`,
    `  durable output  ${rate(w.durable, w.dispatched)}`,
    `  turn limit      ${rate(w.turnLimit, w.dispatched)}`,
    `  salvage         ${w.interrupted ? rate(w.salvaged, w.interrupted) : 'nothing was interrupted'}`,
    `  ended           completed ${w.completed}, turn-limit ${w.turnLimit}, error ${w.error}, unknown ${w.unknown}`,
    ...(w.noReturn ? [`  no return       ${w.noReturn}: still running, or ended without telling anyone`] : []),
    ...(w.notRecorded ? [`  not recorded    ${w.notRecorded}: returned before this version kept the reason`] : []),
    ...(w.turns ? [`  turns           median ${w.turns.median}, p90 ${w.turns.p90}, most ${w.turns.max}`] : []),
    '',
  ]);
  return [...lines, 'turns used against each agent\'s own limit',
    ...budgets.map((b) => `  ${b.agent}: ${b.runs} run(s), p90 ${b.p90}, most ${b.max}, limit ${b.maxTurns ?? 'not declared'}, stopped at it ${b.atLimit}`)].join('\n');
}

export function orchestrationCommand(args, { root, out = console.log, errOut = console.error } = {}) {
  const rest = args.filter((a) => a !== '--json');
  const json = rest.length !== args.length;
  if (rest[0] !== 'report' || (rest.length !== 1 && !(rest.length === 3 && rest[1] === '--wave'))) { errOut(USAGE); return 1; }
  const cnm = (reason) => { out(json ? JSON.stringify({ status: 'could-not-measure', reason }) : `could-not-measure: ${reason}`); return 2; };
  const log = readGateLog(root);
  if (!log.ok) return cnm(log.reason === 'no-log' ? 'this project has no metrics log' : 'the metrics log cannot be read whole');
  const runs = runsOf(log.lines).filter((r) => !rest[2] || r.wave === rest[2]);
  if (!runs.length) return cnm(rest[2] ? 'no subagent of that wave is in the metrics log' : 'no subagent is in the metrics log');
  if (!runs.some((r) => r.recorded)) return cnm(`${runs.length} subagent(s) are in the log, and none has a recorded reason for stopping`);
  const waves = [...new Set(runs.map((r) => r.wave))].map((w) => summariseWave(w, runs.filter((r) => r.wave === w)));
  const budgets = budgetsOf(runs);
  out(json ? JSON.stringify({ status: 'measured', waves, budgets }, null, 2) : render(waves, budgets));
  return 0;
}
