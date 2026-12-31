/**
 * Which files the running subagents of a session were given to write (ROADMAP M101).
 *
 * One journal per session, `scratch/<session>/dispatches.jsonl`. Each dispatch with a declared write
 * set appends one line, in one write, and then reads the whole journal: the ORDER OF THE LINES
 * decides, so of two dispatches of one message one goes. A second line then records the answer. What
 * was refused holds nothing from that moment; what was let go holds its files while its subagent
 * runs. A claim with no answer, because its process was killed or has not finished, is judged again
 * by whoever reads it. There is no lock and no release. Another session has its own journal: two
 * sessions in one project do not see each other.
 *
 * Whether a subagent is still running is read, not remembered:
 *
 *   over      its transcript ends with its report, its closing text or an error, or the runtime told its
 *             parent that it stopped, and no background work of its own is open. Also a dispatch
 *             whose subagent did not appear in START_MS (the person said no, the session was killed)
 *   running   it was written to in the last minutes of the setting, and is not over
 *   unsure    it closed its turn, or was stopped, while background work of its own is open: that work can
 *             write, and its end wakes the agent. Or nothing was written to it for longer than
 *             that. Or its transcript cannot be read. Somebody has to say.
 *
 * A subagent may give a part of its files to one of its own: what it and its ancestors hold does not
 * stand in the way, and while the child runs that part is the child's.
 *
 * An agent that is over holds nothing, and a message starts it again. So a message to it is judged like a dispatch: a new
 * claim, `again` naming the call that sent the agent out, with the files that one declared. A message can name the agent as
 * its dispatch did: `{ call, name }` is a line of its own, written for every dispatch that gives a name.
 */
import fs from 'node:fs';
import path from 'node:path';
import { advance, expandHome, MAX_TRANSCRIPT_BYTES, readSince } from './run.mjs';
import { noticeOf } from './stops.mjs';
import { overlaps } from './write-sets.mjs';

export const START_MS = 2 * 60_000;
export const ANSWERS = Object.freeze(['go', 'ask', 'refused']);

const isClaim = (c) => typeof c?.id === 'string' && (c.again === undefined || typeof c.again === 'string') && Array.isArray(c.writes) && c.writes.every((w) => typeof w === 'string') && Number.isFinite(c.at);
const isName = (c) => typeof c?.call === 'string' && typeof c.name === 'string';
const isAnswer = (c) => typeof c?.id === 'string' && ANSWERS.includes(c.answer);

/** The call that sent out the agent of this claim. */
const originOf = (c) => c.again ?? c.id;

/** `{ claims, names, damaged }`: the claims in their order, each with its `answer`, the names given, and how many lines cannot be read. */
export function parseJournal(text) {
  const lines = String(text ?? '').split('\n').filter((l) => l.trim()).map((l) => { try { return JSON.parse(l); } catch { return null; } });
  const answers = new Map(lines.filter(isAnswer).map((a) => [a.id, a.answer]));
  return {
    claims: lines.filter(isClaim).map((c) => ({ ...c, answer: answers.get(c.id) ?? null })),
    names: lines.filter(isName),
    damaged: lines.filter((l) => !isClaim(l) && !isAnswer(l) && !isName(l)).length,
  };
}

/** Starts with a line end too: what a killed write left behind does not swallow the next line. */
export const journalLine = (entry) => `\n${JSON.stringify(entry)}\n`;

/** The folder of a session's subagents. Inside one, a hook may be given that subagent's own file. */
function subagentsDir(transcript) {
  const dir = path.dirname(transcript);
  return path.basename(transcript).startsWith('agent-') && path.basename(dir) === 'subagents' ? dir : path.join(dir, path.basename(transcript, '.jsonl'), 'subagents');
}

/** The subagents of a session, as the runtime records them: `{ call, id, parent }`. */
function agentsIn(dir) {
  let names;
  try { names = fs.readdirSync(dir).filter((f) => f.endsWith('.meta.json')); } catch { return []; }
  return names.flatMap((f) => {
    try {
      const meta = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      const id = /^agent-(.+)\.meta\.json$/.exec(f)?.[1];
      return id && typeof meta.toolUseId === 'string' ? [{ call: meta.toolUseId, id, parent: typeof meta.parentAgentId === 'string' ? meta.parentAgentId : null, name: typeof meta.name === 'string' ? meta.name : null }] : [];
    } catch { return []; }
  });
}

/** When was the parent told, after byte `offset`, that `agentId` stopped? null: not told, or not readable. */
function toldItStopped(transcript, offset, agentId) {
  let from = Number.isSafeInteger(offset) && offset >= 0 ? offset : 0;
  try {
    const { size } = fs.statSync(transcript);
    if (from > size) from = 0;
    if (size - from > MAX_TRANSCRIPT_BYTES) from = size - MAX_TRANSCRIPT_BYTES;
  } catch { return null; }
  let when = null;
  readSince(transcript, from, (r) => { if (noticeOf(r)?.agentId === agentId) when = Date.parse(r.timestamp ?? '') || 0; });
  return when;
}

const is = (state, why = null) => ({ state, why });

/** What the session's files say about its subagents: `{ stateOf(claim), ancestorsOf(claim), callsOf(to) }`. */
export function sessionOf({ transcriptPath, silentMinutes, claims, names = [], now = Date.now() }) {
  const dir = typeof transcriptPath === 'string' && transcriptPath ? subagentsDir(expandHome(transcriptPath)) : null;
  const agents = dir ? agentsIn(dir) : [];
  const byCall = new Map(agents.map((a) => [a.call, a]));
  const byId = new Map(agents.map((a) => [a.id, a]));
  const byClaim = new Map(claims.map((c) => [c.id, c]));

  function stateOf(claim) {
    const agent = byCall.get(originOf(claim));
    const own = agent ? path.join(dir, `agent-${agent.id}.jsonl`) : null;
    let stat = null;
    try { stat = own ? fs.statSync(own) : null; } catch { /* not there yet */ }
    const quiet = (since) => now - since > silentMinutes * 60_000;
    if (!stat) {
      // The person was asked about it, and may have said no or not yet answered.
      if (claim.answer === 'ask') return quiet(claim.at) ? is('over') : is('unsure', 'the person was asked about it, and it has not started');
      return now - claim.at < START_MS ? is('running') : is('over');
    }
    // The message was let go and the agent has not written since: it is about to.
    if (claim.again && stat.mtimeMs < claim.at && now - claim.at < START_MS) return is('running');
    const run = advance(own);
    if (!run) return is('unsure', 'its transcript cannot be read');
    const parent = agent.parent ? path.join(dir, `agent-${agent.parent}.jsonl`) : `${path.dirname(dir)}.jsonl`;
    const told = toldItStopped(parent, agent.parent ? 0 : claim.offset, agent.id);
    // Written to after the notice: the agent was sent a message and goes on.
    const stopped = told !== null && stat.mtimeMs <= told + 5000;
    if (stopped || ['text', 'report', 'error'].includes(run.end)) {
      return Object.keys(run.open).length ? is('unsure', 'it closed its turn, but background work it started has not been reported as ended') : is('over');
    }
    return quiet(stat.mtimeMs) ? is('unsure', `nothing was written to it for ${Math.floor((now - stat.mtimeMs) / 60_000)} minutes`) : is('running');
  }

  /** The ids of the calls that sent out the sender of `claim`, and the sender of that one, and so on up. */
  function ancestorsOf(claim) {
    const found = new Set();
    const seen = new Set();
    // Started again by a message, which may come from somebody else than the agent that sent it out.
    const parents = [claim.by, ...(claim.again ? [byCall.get(claim.again)?.parent, byClaim.get(claim.again)?.by] : [])];
    for (const first of parents) {
      for (let id = first ?? null; id && !seen.has(id);) {
        seen.add(id);
        const agent = byId.get(id);
        if (!agent) break;
        found.add(agent.call);
        id = agent.parent ?? byClaim.get(agent.call)?.by ?? null;
      }
    }
    return found;
  }
  /** The calls that sent out the agent with this id or this name. More than one: the name was given twice. */
  function callsOf(to) {
    if (byId.has(to)) return [byId.get(to).call];
    const calls = [...new Set([...names.filter((n) => n.name === to).map((n) => n.call), ...agents.filter((a) => a.name === to).map((a) => a.call)])];
    const started = calls.filter((c) => byCall.has(c));
    // Refused, or not let go by the person: no agent has the name from that call.
    return started.length ? started : calls.filter((c) => byClaim.get(c)?.answer !== 'refused');
  }
  return { stateOf, ancestorsOf, callsOf };
}

/**
 * What stands in the way of the claim `id`: `[{ claim, pairs, state, why }]`, empty when nothing does.
 * One that was only warned or asked about runs, and holds.
 */
export function conflictsOf(claims, id, { stateOf, ancestorsOf, roots = [] }) {
  const states = new Map();
  const state = (c) => { if (!states.has(c)) states.set(c, stateOf(c)); return states.get(c); };
  let held = [];
  for (const claim of claims) {
    if (claim.answer === 'refused' && claim.id !== id) continue;
    const kin = ancestorsOf(claim);
    const met = held.filter((h) => !kin.has(originOf(h)) && originOf(h) !== originOf(claim)).map((h) => ({ claim: h, pairs: overlaps(claim.writes, h.writes, roots) }))
      .filter((x) => x.pairs.length).map((x) => ({ ...x, ...state(x.claim) })).filter((x) => x.state !== 'over');
    // While a child runs, the part its parent gave it is the child's: one of them is named, not both.
    const given = (x, mine) => met.some((y) => y.state === 'running' && y.pairs.some(([m]) => m === mine) && ancestorsOf(y.claim).has(originOf(x.claim)));
    const against = met.map((x) => ({ ...x, pairs: x.pairs.filter(([mine]) => !given(x, mine)) })).filter((x) => x.pairs.length);
    if (claim.id === id) return against;
    if (claim.answer || claim.policy !== 'refuse' || !against.some((x) => x.state === 'running')) held = [...held.filter((h) => originOf(h) !== originOf(claim)), claim];
  }
  return [];
}
