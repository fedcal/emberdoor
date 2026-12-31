/**
 * Bounded loops with named end states (ROADMAP M101, decision D70; contract loop.v1).
 *
 *   loop start <name> --goal <text> [--max-iterations n] [--max-tokens n]
 *   loop next <name>                                     may another iteration start? 0 yes, 1 it has ended
 *   loop done <name> <n> --outcome kept|reverted|failed [--tokens n] [--measure <text>] [--goal-met]
 *   loop end <name> --state goal-met|gave-up|failed [--reason <text>]
 *   loop status <name>
 *
 * Each command appends one line to `blackboard/loops/<name>.jsonl`, in one write, and works out the
 * state from the whole journal. The order of the lines decides, so that of two processes asking for
 * the last iteration one gets it. An iteration counts from the moment it was granted: one that was
 * killed used its place. `<name>.loop.json` beside it is the loop.v1 record, for reading.
 *
 * A journal with a line that cannot be read grants nothing: what that line held, an iteration, an end or
 * the limits, is not known. Every command says so and exits 2 until a person repairs or removes it.
 *
 * A loop started with no limit has none, and its record says so. It is a counter that answers, not a
 * supervisor: a program that does not ask `next` is not stopped by it.
 */
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { emberdoorInitialised, paths } from '../emberdoor.mjs';
import { readInside, safeAppend, safeWrite } from '../safe-write.mjs';

export const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const OUTCOMES = Object.freeze(['kept', 'reverted', 'failed']);
const LIMITS = Object.freeze(['iteration-limit', 'token-limit']);
export const DECLARED_ENDS = Object.freeze(['goal-met', 'gave-up', 'failed']);

export function statedLimits({ maxIterations, maxTokens }) {
  const one = (value, what) => (value === null ? `no limit was set on the number of ${what}` : `at most ${value} ${what}`);
  return `${one(maxIterations, 'iterations')}; ${one(maxTokens, 'tokens')}`;
}

const parseLine = (line) => { try { const e = JSON.parse(line); return e && typeof e === 'object' && typeof e.kind === 'string' ? e : null; } catch { return null; } };
const parseLines = (text) => String(text ?? '').split('\n').map(parseLine).filter(Boolean);
/** The numbers of the lines that hold something this cannot read. */
export const damagedLines = (text) => String(text ?? '').split('\n').flatMap((line, i) => (line.trim() && !parseLine(line) ? [i + 1] : []));

const end = (loop, endState, e, endReason) => ({ ...loop, endState, endedAt: e.at, ...(endReason && { endReason }) });

/** The bound that was reached, or null. Looked at between iterations. */
function bound(loop) {
  if (loop.maxTokens !== null && loop.tokens >= loop.maxTokens) return 'token-limit';
  return loop.maxIterations !== null && loop.iterations.length >= loop.maxIterations ? 'iteration-limit' : null;
}

const waiting = (loop) => loop.iterations.filter((i) => i.outcome === 'not-reported');

const APPLY = {
  begin(loop, e) {
    const reached = bound(loop);
    if (reached) return end(loop, reached, e);
    // A token bound holds only when each iteration says what it used before the next one starts.
    if (loop.maxTokens !== null && waiting(loop).length) return loop;
    return { ...loop, iterations: [...loop.iterations, { n: loop.iterations.length + 1, id: e.id, outcome: 'not-reported', tokens: null }] };
  },
  done(loop, e) {
    const open = loop.iterations.find((i) => i.n === e.n && i.outcome === 'not-reported');
    if (!open) return loop;
    const iterations = loop.iterations.map((i) => (i === open ? { ...i, outcome: e.outcome, tokens: e.tokens, doneBy: e.id, ...(e.measure && { measure: e.measure }) } : i));
    const next = { ...loop, iterations, tokens: loop.tokens + (e.tokens ?? 0) };
    // An iteration that was at work when the loop reached its bound still says how it went.
    if (e.goalMet && (!loop.endState || LIMITS.includes(loop.endState))) return end(next, 'goal-met', e);
    if (loop.endState) return next;
    const reached = waiting(next).length ? null : bound(next);
    return reached ? end(next, reached, e) : next;
  },
  end: (loop, e) => end({ ...loop, endedBy: e.id }, e.state, e, e.reason),
};

/** The state a journal describes, or null when it starts no loop. Pure. */
export function loopState(text) {
  return parseLines(text).reduce((loop, e) => {
    if (e.kind === 'start') return loop ?? { id: e.id, goal: e.goal, maxIterations: e.maxIterations ?? null, maxTokens: e.maxTokens ?? null, startedAt: e.at, endedAt: null, endState: null, iterations: [], tokens: 0 };
    return !loop || (loop.endState && e.kind !== 'done') || !Object.hasOwn(APPLY, e.kind) ? loop : APPLY[e.kind](loop, e);
  }, null);
}

/** The loop.v1 record of a state. */
export function loopRecord(name, loop) {
  const { maxIterations, maxTokens } = loop;
  return {
    schema: 'loop.v1', producedBy: 'emberdoor-cli', loop: name, goal: loop.goal,
    limits: { maxIterations, maxTokens, stated: statedLimits(loop) },
    status: loop.endState ? 'ended' : 'running', endState: loop.endState, ...(loop.endReason && { endReason: loop.endReason }),
    iterations: loop.iterations.map(({ n, outcome, tokens, measure }) => ({ n, outcome, tokens, ...(measure && { measure }) })),
    tokens: loop.tokens, startedAt: loop.startedAt, endedAt: loop.endedAt,
  };
}

export function loopFiles(root, name) {
  const dir = path.join(paths(root).blackboard, 'loops');
  return { journal: path.join(dir, `${name}.jsonl`), record: path.join(dir, `${name}.loop.json`) };
}

const recordText = (name, loop) => `${JSON.stringify(loopRecord(name, loop), null, 2)}\n`;

/** Write the record until it is that of the journal as it stands: of two writers the later state stays. */
function keepRecord(root, name, files) {
  for (let i = 0; i < 20; i += 1) {
    const before = readInside(root, files.journal);
    safeWrite(root, files.record, recordText(name, loopState(before)));
    if (readInside(root, files.journal) === before) return;
  }
}

/** Append one event and return `{ id, loop }` as the journal has it then. */
function record(root, name, event) {
  const files = loopFiles(root, name);
  const id = randomUUID();
  // Starts with a line end too: a line cut short by a kill does not swallow this one.
  safeAppend(root, files.journal, `\n${JSON.stringify({ ...event, id, at: new Date().toISOString() })}\n`);
  const loop = loopState(readInside(root, files.journal));
  if (!loop) throw new Error('the journal cannot be read back');
  keepRecord(root, name, files);
  return { id, loop };
}

const count = (v) => (v === undefined ? null : /^[1-9]\d{0,11}$/.test(v) ? Number(v) : NaN);
const amount = (v) => (v === undefined ? null : /^\d{1,12}$/.test(v) ? Number(v) : NaN);
const said = (loop) => {
  const open = waiting(loop).length;
  return [
    loop.endState ? `ended: ${loop.endState}${loop.endReason ? ` (${loop.endReason})` : ''}` : 'running',
    `${loop.iterations.length} iteration(s), ${loop.tokens} token(s) reported${open ? `, ${open} iteration(s) not reported` : ''}`,
    `limits: ${statedLimits(loop)}`,
  ].join('\n');
};

const COMMANDS = {
  start(root, name, { flags }) {
    const limits = { maxIterations: count(flags['max-iterations']), maxTokens: count(flags['max-tokens']) };
    if (!flags.goal || flags.goal.length > 500 || Object.values(limits).some(Number.isNaN)) return null;
    if (loopState(readInside(root, loopFiles(root, name).journal))) return { code: 1, text: `the loop ${name} exists already: give this one another name` };
    const { id, loop } = record(root, name, { kind: 'start', goal: flags.goal, ...limits });
    return loop.id === id ? { code: 0, text: `started ${name}\nlimits: ${statedLimits(loop)}` } : { code: 1, text: `the loop ${name} was started by another process at the same moment` };
  },
  next(root, name) {
    const { id, loop } = record(root, name, { kind: 'begin' });
    const mine = loop.iterations.find((i) => i.id === id);
    const silent = waiting(loop).filter((i) => i !== mine).map((i) => i.n);
    const note = silent.length ? `\niteration ${silent.join(', ')} was never reported: it may be at work, or was killed. Look at what it left before doing it again.` : '';
    if (mine) return { code: 0, text: `iteration ${mine.n}${loop.maxIterations === null ? ', no limit was set' : ` of ${loop.maxIterations}`}${note}` };
    if (loop.endState) return { code: 1, text: said(loop) };
    return { code: 2, text: `could-not-measure: iteration ${waiting(loop).map((i) => i.n).join(', ')} has not said how many tokens it used, and this loop has a token limit. Record it with \`loop done\` first.` };
  },
  done(root, name, { flags, rest }) {
    const n = count(rest[0]);
    const tokens = amount(flags.tokens);
    if (rest.length !== 1 || !Number.isInteger(n) || Number.isNaN(tokens) || !OUTCOMES.includes(flags.outcome) || (flags.measure ?? '').length > 200) return null;
    const before = loopState(readInside(root, loopFiles(root, name).journal));
    if (before.maxTokens !== null && tokens === null) return { code: 1, text: 'this loop has a token limit: say how many this iteration used with --tokens' };
    const { id, loop } = record(root, name, { kind: 'done', n, outcome: flags.outcome, tokens, goalMet: flags['goal-met'] === true, ...(flags.measure && { measure: flags.measure }) });
    if (loop.iterations.some((i) => i.doneBy === id)) return { code: 0, text: said(loop) };
    return { code: 1, text: `iteration ${n} is not open, nothing was recorded\n${said(loop)}` };
  },
  end(root, name, { flags }) {
    if (!DECLARED_ENDS.includes(flags.state) || (flags.reason ?? '').length > 500) return null;
    const { id, loop } = record(root, name, { kind: 'end', state: flags.state, ...(flags.reason && { reason: flags.reason }) });
    return { code: loop.endedBy === id ? 0 : 1, text: said(loop) };
  },
  status(root, name) {
    const files = loopFiles(root, name);
    const loop = loopState(readInside(root, files.journal));
    // A kill between the journal and the record leaves an older record behind.
    if (readInside(root, files.record) !== recordText(name, loop)) keepRecord(root, name, files);
    return { code: 0, text: said(loop) };
  },
};

/** loop.v1: an ended loop names its end state, a running one has none, and a bound it ended at was set. */
export function loopProblems(doc) {
  const problems = [];
  if ((doc?.status === 'ended') !== (typeof doc?.endState === 'string')) problems.push('#/endState: an ended loop names its end state, and a running one has none');
  if (doc?.endState === 'iteration-limit' && doc?.limits?.maxIterations === null) problems.push('#/endState: iteration-limit, but no limit was set');
  if (doc?.endState === 'token-limit' && doc?.limits?.maxTokens === null) problems.push('#/endState: token-limit, but no limit was set');
  return problems;
}

/** `parsed` is `{ flags, rest }`. Returns `{ code, text }`, or null for a usage error. */
export function loopCommand(root, parsed) {
  const [verb, name, ...rest] = parsed?.rest ?? [];
  if (!Object.hasOwn(COMMANDS, verb ?? '') || !NAME.test(name ?? '') || (rest.length && verb !== 'done')) return null;
  if (!emberdoorInitialised(root)) return { code: 2, text: 'could-not-measure: this project has no Emberdoor state folder; run `emberdoor init`' };
  try {
    const { journal } = loopFiles(root, name);
    const damaged = damagedLines(readInside(root, journal));
    if (damaged.length) {
      return { code: 2, text: `could-not-measure: line ${damaged.join(', ')} of ${path.relative(root, journal).split(path.sep).join('/')} cannot be read. It may hold an iteration, the end or the limits of this loop, so nothing is granted or recorded. Repair or remove the line, or start a loop with another name.` };
    }
    if (verb !== 'start' && !loopState(readInside(root, loopFiles(root, name).journal))) return { code: 2, text: `could-not-measure: no loop named ${name}` };
    return COMMANDS[verb](root, name, { flags: parsed.flags, rest });
  } catch (err) {
    return { code: 2, text: `could-not-measure: ${err.message}` };
  }
}
