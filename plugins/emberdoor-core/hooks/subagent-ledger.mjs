#!/usr/bin/env node
/**
 * Stop — record the subagents the runtime stopped (ROADMAP M101). Never blocks and prints nothing.
 *
 * Contract:
 *  1. An agent stopped at its turn limit, or by a failure, gets no SubagentStop. Its parent gets a
 *     notice, and this hook turns each notice in the parent's transcript into one `subagent_return`
 *     event with the reason, so that `emberdoor orchestration report` can count it.
 *  2. Only what the transcript gained since the last run is read. The place reached is kept in
 *     `scratch/<session>/subagent-ledger.json`; when that file is lost, a notice may be recorded a
 *     second time, and the report counts an agent once.
 *  3. Ids, counts and fixed words only. No text of a transcript is stored.
 *  4. Silent and stateless before `emberdoor init`, under `enforcement: "off"` and without a session id.
 */
import path from 'node:path';
import { config, emberdoorInitialised, noOpinion, paths, projectRoot, readHookInput, recordMetric } from '../lib/emberdoor.mjs';
import { sessionDirName } from '../lib/read-ledger.mjs';
import { readInside, safeWrite } from '../lib/safe-write.mjs';
import { mainCheckout, stoppedAgents } from '../lib/orchestration/stops.mjs';

const input = await readHookInput();
const root = mainCheckout(projectRoot(input.cwd));
const session = sessionDirName(input.session_id);
if (!session || !emberdoorInitialised(root) || config(root).enforcement === 'off') noOpinion();

const file = path.join(paths(root).scratch, session, 'subagent-ledger.json');
let offset = 0;
try {
  const stored = JSON.parse(readInside(root, file) ?? '{}').offset;
  if (Number.isSafeInteger(stored) && stored > 0) offset = stored;
} catch { /* read from the start again */ }

try {
  const found = stoppedAgents({ transcriptPath: input.transcript_path, session: input.session_id, offset, root });
  if (found) {
    for (const event of found.events) recordMetric(root, event);
    if (found.offset !== offset) safeWrite(root, file, JSON.stringify({ offset: found.offset }));
  }
} catch { /* a record that cannot be kept must not stop a session */ }
noOpinion();
