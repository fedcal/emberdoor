/**
 * Which files the running subagents of a session were given to write (ROADMAP M101).
 *
 * One journal per session, `scratch/<session>/dispatches.jsonl`. Each dispatch with a declared write
 * set appends one line, in one write, and then reads the whole journal: the ORDER OF THE LINES
 * decides. A claim is granted when no claim granted before it, whose subagent is still running,
 * meets it. Everyone who reads the same journal comes to the same answer, so two dispatches of one
 * message cannot both pass, and a process killed at any point leaves nothing to clean up: there is
 * no lock and no release.
 *
 * Whether a subagent is still running is read, not remembered. It is over when its transcript ends
 * with its report, its closing text or an error, when the runtime told the parent that it stopped,
 * or when nothing was written to it for STALE_MS. A dispatch whose subagent never appeared (the
 * person said no, the session was killed) counts for START_MS.
 */
import fs from 'node:fs';
import path from 'node:path';
import { advance, expandHome, MAX_TRANSCRIPT_BYTES, readSince, transcriptOf } from './run.mjs';
import { noticeOf } from './stops.mjs';
import { overlaps } from './write-sets.mjs';

export const STALE_MS = 30 * 60_000;
export const START_MS = 2 * 60_000;

/** The lines of the journal. One cut short by a kill is no claim. */
export function parseJournal(text) {
  return String(text ?? '').split('\n').flatMap((line) => {
    let c;
    try { c = JSON.parse(line); } catch { return []; }
    return c && typeof c.id === 'string' && Array.isArray(c.writes) && c.writes.every((w) => typeof w === 'string') && Number.isFinite(c.at) ? [c] : [];
  });
}

/** Starts with a line end too: what a killed write left behind does not swallow the next claim. */
export const claimLine = (claim) => `\n${JSON.stringify(claim)}\n`;

/** The subagents of a session by the tool call that sent them out, as the runtime records them. */
function agentsByCall(transcript) {
  const dir = path.join(path.dirname(transcript), path.basename(transcript, '.jsonl'), 'subagents');
  let names;
  try { names = fs.readdirSync(dir).filter((f) => f.endsWith('.meta.json')); } catch { return new Map(); }
  return new Map(names.flatMap((f) => {
    try { return [[JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).toolUseId, /^agent-(.+)\.meta\.json$/.exec(f)?.[1]]]; } catch { return []; }
  }).filter(([call, id]) => typeof call === 'string' && id));
}

/** Was the parent told, after byte `offset`, that `agentId` stopped, with nothing sent to it since? */
function toldItStopped(transcript, offset, agentId) {
  let from = Number.isSafeInteger(offset) && offset >= 0 ? offset : 0;
  try {
    const { size } = fs.statSync(transcript);
    if (from > size) from = 0;
    if (size - from > MAX_TRANSCRIPT_BYTES) from = size - MAX_TRANSCRIPT_BYTES;
  } catch { return false; }
  let when = null;
  readSince(transcript, from, (r) => { if (noticeOf(r)?.agentId === agentId) when = Date.parse(r.timestamp ?? '') || 0; });
  return when;
}

/** `(claim) => boolean`: is the subagent of this claim still running? */
export function livenessOf({ transcriptPath, now = Date.now() }) {
  const transcript = typeof transcriptPath === 'string' ? expandHome(transcriptPath) : null;
  let agents = null;
  return (claim) => {
    agents ??= transcript ? agentsByCall(transcript) : new Map();
    const agentId = agents.get(claim.id);
    const own = agentId ? transcriptOf(transcript, agentId) : null;
    let stat = null;
    try { stat = own ? fs.statSync(own) : null; } catch { /* not there yet */ }
    if (!stat) return now - claim.at < START_MS;
    if (now - stat.mtimeMs > STALE_MS) return false;
    const run = advance(own);
    if (run && ['text', 'report', 'error'].includes(run.end)) return false;
    const stopped = toldItStopped(transcript, claim.offset, agentId);
    // Written to after the notice: the agent was sent a message and goes on.
    return stopped === false || stopped === null || stat.mtimeMs > stopped + 5000;
  };
}

/**
 * What stands in the way of the claim `id`: `[{ claim, pairs }]`, empty when it is granted.
 * A claim that was refused holds nothing; one that was only warned about runs, and holds.
 */
export function conflictsOf(claims, id, { isLive, roots = [] }) {
  const alive = new Map();
  const live = (c) => { if (!alive.has(c)) alive.set(c, isLive(c)); return alive.get(c); };
  let held = [];
  for (const claim of claims) {
    const against = held.map((h) => ({ claim: h, pairs: overlaps(claim.writes, h.writes, roots) })).filter((x) => x.pairs.length && live(x.claim));
    if (claim.id === id) return against;
    if (!against.length || claim.policy !== 'refuse') held = [...held, claim];
  }
  return [];
}
