/**
 * How a subagent ended, as one `subagent_return` event (ROADMAP M101).
 *
 * Two places know, and neither knows everything:
 *
 *  1. SubagentStop, for an agent that gave its report or its closing text. Its transcript says how
 *     it ended (lib/orchestration/run.mjs).
 *  2. The transcript of the PARENT, for an agent the runtime stopped. SubagentStop does not run for
 *     it: of 12 agents stopped at their turn limit between 2026-12-25 and 2026-12-31, 11 had no run
 *     of our SubagentStop hooks at that moment. What the parent gets is a notice, a record with
 *     `origin: { kind: "task-notification", turnLimit: { turns }, failure }`, written by the runtime
 *     (observed 2.1.337 to 2.1.358). hooks/subagent-ledger.mjs reads it when the parent stops.
 *
 *   stopReason  completed   it ended with its closing text or its report
 *               turn-limit  the runtime said so, or it stopped in the middle of its work at its limit
 *               error       the last thing is an API error, or the runtime reported a failure
 *               cut-off     it stopped in the middle of its work, below its limit or with none known
 *               unknown     its transcript could not be read
 *
 * `at` is the moment of the stop as the transcript has it, and `commits` and `artifacts` name the work the
 * agent left (work.mjs), so that the report can look for it: neither depends on when the event was recorded.
 *
 * Ids, counts and fixed words only. A fact that could not be read is absent, never false.
 */
import fs from 'node:fs';
import path from 'node:path';
import { emberdoorInitialised } from '../emberdoor.mjs';
import { advance, declaredTurns, expandHome, MAX_TRANSCRIPT_BYTES, readSince, SLUG, transcriptOf } from './run.mjs';
import { commitsOf } from './work.mjs';

export const STOP_REASONS = Object.freeze(['completed', 'turn-limit', 'error', 'cut-off', 'unknown']);
export const INTERRUPTED = new Set(['turn-limit', 'error', 'cut-off']);
/** Read this much from the end of a parent transcript that is too large to be read whole. */
const TAIL = 32 * 1024 * 1024;

export function stopReasonOf(run, maxTurns) {
  if (run.end === 'error') return 'error';
  if (run.end === 'text' || run.end === 'report') return 'completed';
  return maxTurns !== null && run.turns >= maxTurns ? 'turn-limit' : 'cut-off';
}

/** What joins the start of a subagent to its return: ids, whole or not at all. */
export const startIds = (input) => ({
  ...(SLUG.test(input.agent_id ?? '') && { agentId: input.agent_id }),
  ...(SLUG.test(input.session_id ?? '') && { session: input.session_id }),
});

/** The record the runtime keeps beside the transcript of a subagent. */
function metaOf(transcript) {
  try { return JSON.parse(fs.readFileSync(transcript.replace(/\.jsonl$/, '.meta.json'), 'utf8')) ?? {}; } catch { return {}; }
}
/** The worktree made for this agent alone, or null. */
function worktreeOf(transcript, agentId) {
  const said = metaOf(transcript).worktreePath;
  const usual = path.basename(String(said ?? '')) === `agent-${agentId}`;
  return usual && path.isAbsolute(said) ? said : null;
}

/**
 * `root`: where the state is kept. `artifactWritten` is absent when nobody can tell whether the agent committed, and
 * `commitsKnown: false` says that it may have made others than `commits`.
 */
function facts(run, { root, input, transcript }) {
  const { commits, known } = commitsOf(run, { root, input, worktree: worktreeOf(transcript, input.agent_id) });
  const written = run.artifactWritten || commits.length > 0;
  return {
    turns: run.turns, ...((written || known) && { artifactWritten: written }),
    ...(run.wave && { wave: run.wave }), ...(run.handoff && { handoff: run.handoff }),
    ...(commits.length && { commits }), ...(!known && { commitsKnown: false }), ...(run.artifacts.length && { artifacts: run.artifacts }),
  };
}
const momentOf = (time) => (Number.isFinite(Date.parse(time ?? '')) ? { at: new Date(time).toISOString() } : {});

/** The checkout whose state folder holds what is recorded of a subagent. */
export const keptIn = (root) => [mainCheckout(root), root].find(emberdoorInitialised) ?? root;

/** The fields of the event for a SubagentStop. Never throws: a hook that records must not stop a session. */
export function describeStop(input, options = {}) {
  const ids = startIds(input);
  try {
    const maxTurns = declaredTurns(input.agent_type, options);
    const file = typeof input.agent_transcript_path === 'string' ? expandHome(input.agent_transcript_path) : null;
    const run = file ? advance(file) : null;
    if (!run) return { ...ids, maxTurns, stopReason: 'unknown' };
    return { ...ids, maxTurns, stopReason: stopReasonOf(run, maxTurns), ...momentOf(run.lastAt), ...facts(run, { root: keptIn(options.root ?? '.'), input, transcript: file }) };
  } catch {
    return { ...ids, stopReason: 'unknown' };
  }
}

const TASK = /<task-id>([A-Za-z0-9][A-Za-z0-9._-]{0,63})<\/task-id>/;

/** The notice a record of the parent's transcript holds about a stopped agent, or null. */
export function noticeOf(record) {
  const origin = record.origin ?? record.attachment?.origin;
  if (origin?.kind !== 'task-notification' || (!origin.turnLimit && !origin.failure)) return null;
  // The id is only in the text of the notice. It is a key here: it names a file beside the parent's.
  const agentId = TASK.exec(JSON.stringify(record.message?.content ?? record.attachment?.prompt ?? ''))?.[1];
  if (!agentId) return null;
  const turns = origin.turnLimit?.turns;
  return { agentId, stopReason: origin.turnLimit ? 'turn-limit' : 'error', maxTurns: Number.isInteger(turns) && turns > 0 ? turns : null, ...momentOf(record.timestamp) };
}

/**
 * The events for the agents the runtime stopped, from what `parentTranscript` gained after `offset`:
 * `{ offset, events }`, or null when it cannot be read. One notice can be written twice, queued and
 * then delivered: one event each, by agent and moment of its run.
 */
export function stoppedAgents({ transcriptPath, session, offset = 0, root = '.', options = {} }) {
  if (typeof transcriptPath !== 'string') return null;
  const file = expandHome(transcriptPath);
  let from = offset;
  try {
    const { size } = fs.statSync(file);
    if (from > size) from = 0; // another file in its place
    if (size - from > MAX_TRANSCRIPT_BYTES) from = size - TAIL;
  } catch { return null; }
  const found = new Map();
  const end = readSince(file, from, (record) => {
    const notice = noticeOf(record);
    if (notice) found.set(notice.agentId, notice);
  });
  if (end === null) return null;
  const events = [...found.values()].map(({ agentId, stopReason, maxTurns, at }) => {
    const own = transcriptOf(file, agentId);
    const run = own ? advance(own) : null;
    const agent = own ? String(metaOf(own).agentType ?? '') : '';
    return {
      kind: 'subagent_return', agent: agent || 'unnamed', agentId, ...(SLUG.test(session ?? '') && { session }), via: 'notice',
      maxTurns: maxTurns ?? declaredTurns(agent, { root, ...options }), stopReason,
      ...(at && { at }),
      // Sent a message after the notice, and done since: its own transcript says so, whatever else was recorded.
      ...(at && run && ['text', 'report'].includes(run.end) && Date.parse(run.lastAt ?? '') > Date.parse(at) && { later: 'completed' }),
      // The runtime's own figure for a limit; the transcript may already hold what came after it.
      ...(run ? { ...facts(run, { root: keptIn(root), input: { session_id: session, agent_id: agentId }, transcript: own }), ...(maxTurns !== null && { turns: maxTurns }) } : maxTurns !== null && { turns: maxTurns }),
    };
  });
  return { offset: end, events };
}

/**
 * The checkout whose log lives on. A linked worktree is removed with everything Emberdoor wrote in
 * it, so what an isolated agent did is recorded in the main checkout. The link must hold in both
 * directions (`.git` names the folder, the folder names this `.git`): a hand-written `.git` file
 * cannot send a write to another repository.
 */
export function mainCheckout(root) {
  try {
    const dotGit = path.join(root, '.git');
    if (!fs.lstatSync(dotGit).isFile()) return root;
    const admin = /^gitdir:\s*(.+?)\s*$/m.exec(fs.readFileSync(dotGit, 'utf8'))?.[1];
    if (!admin) return root;
    const dir = path.resolve(root, admin);
    const back = path.resolve(dir, fs.readFileSync(path.join(dir, 'gitdir'), 'utf8').trim());
    if (fs.realpathSync(back) !== fs.realpathSync(dotGit)) return root;
    const common = path.resolve(dir, fs.readFileSync(path.join(dir, 'commondir'), 'utf8').trim());
    return path.basename(common) === '.git' ? path.dirname(common) : root;
  } catch { return root; }
}
