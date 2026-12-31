/**
 * Where a run stands: the turns it used of its limit, and how full its context is (ROADMAP M101).
 * One small file per run, `scratch/<session>/run-<agent id | main>.json`, so that each turn reads
 * only what the transcript gained. Two hooks at once compute the same from the same bytes; the file
 * is replaced whole, and when it is lost the transcript is read again from the start.
 */
import fs from 'node:fs';
import path from 'node:path';
import { emberdoorInitialised, paths, projectRoot } from '../emberdoor.mjs';
import { sessionDirName } from '../read-ledger.mjs';
import { readInside, safeWrite } from '../safe-write.mjs';
import { advance, expandHome, MAX_TRANSCRIPT_BYTES, newRun, RUN_FORMAT, SLUG, transcriptOf } from './run.mjs';
import { mainCheckout } from './stops.mjs';

const TAIL = 32 * 1024 * 1024;

/**
 * The project whose settings and state count for work done in `cwd`: its own checkout, or the main one
 * when the state folder is not committed and an isolated subagent has none. null before `emberdoor init`.
 */
export function stateHome(cwd) {
  const own = projectRoot(cwd);
  return [own, mainCheckout(own)].find(emberdoorInitialised) ?? null;
}

/** The transcript of the run a hook speaks for: the subagent's own, or the session's. */
export function ownTranscript(input) {
  if (SLUG.test(input.agent_id ?? '')) return transcriptOf(input.transcript_path, input.agent_id);
  return typeof input.transcript_path === 'string' && input.transcript_path ? expandHome(input.transcript_path) : null;
}

export function runFile(root, input) {
  const session = sessionDirName(input.session_id);
  if (!session) return null;
  return path.join(paths(root).scratch, session, `run-${SLUG.test(input.agent_id ?? '') ? input.agent_id : 'main'}.json`);
}

function stored(root, file) {
  try {
    const s = JSON.parse(readInside(root, file) ?? 'null');
    const ok = s && s.format === RUN_FORMAT && Number.isSafeInteger(s.offset) && Number.isSafeInteger(s.turns) && Array.isArray(s.ids) && s.pending !== null && typeof s.pending === 'object';
    return ok ? { ...newRun(), ...s } : null;
  } catch { return null; }
}

/** The run as it stands now, `told` included, or null when its transcript cannot be read. */
export function currentRun(root, input) {
  const file = runFile(root, input);
  const transcript = ownTranscript(input);
  if (!file || !transcript) return null;
  const known = stored(root, file);
  let run = known ? advance(transcript, known) : null;
  if (!run) {
    let size;
    try { ({ size } = fs.statSync(transcript)); } catch { return null; }
    // A session too large to be read whole: what counts for the context is at its end.
    run = advance(transcript, { ...newRun(), offset: size > MAX_TRANSCRIPT_BYTES ? size - TAIL : 0 });
  }
  return run && { ...run, told: known?.told ?? {} };
}

export function keepRun(root, input, run) {
  safeWrite(root, runFile(root, input), JSON.stringify(run));
}

/** The size of the context window the runtime names in the input of a tool hook (2.1.345), or null. */
export function windowOf(input) {
  const size = input.context_window?.context_window_size;
  return Number.isFinite(size) && size > 0 ? size : null;
}

/**
 * `{ measured, under, share, checkpointed }`. `measured: false` when the runtime names no window or the
 * transcript no usage: no pressure is then claimed, and none is denied. `checkpointed`: a handoff was
 * accepted while the context was already this full, and not compacted since.
 */
export function pressureOf(run, window, at) {
  if (!run || !window || !run.contextTokens) return { measured: false, under: false, share: null, checkpointed: false };
  const share = run.contextTokens / window;
  return { measured: true, under: share >= at, share, checkpointed: run.handoffTokens / window >= at };
}
