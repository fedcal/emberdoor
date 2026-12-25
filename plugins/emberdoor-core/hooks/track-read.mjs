#!/usr/bin/env node
/**
 * PostToolUse(Read|Grep|Write|Edit|NotebookEdit) — records which files this session knows,
 * for the read-before-write gate in guard-write.mjs. Never emits output and never blocks.
 *
 * Contract:
 *  1. Read marks its `file_path`. Grep marks its `path` only when that path is a regular file —
 *     a grep over a directory is not a read of every file beneath it.
 *  2. Write, Edit and NotebookEdit mark their target: PostToolUse fires only after the tool
 *     succeeded, so a file the session created, or a write the user approved, is known from then
 *     on — and a write the user declined is not.
 *  3. Only a sha256 of the normalised path is stored (lib/read-ledger.mjs). No content, no path.
 *  4. Silent and stateless before `emberdoor init`, and without a session id.
 */
import fs from 'node:fs';
import path from 'node:path';
import { readHookInput, projectRoot, emberdoorInitialised, noOpinion } from '../lib/emberdoor.mjs';
import { markKnown, sessionDirName, fileRoots } from '../lib/read-ledger.mjs';

const input = await readHookInput();
const tool = String(input.tool_name || '');
const ti = input.tool_input && typeof input.tool_input === 'object' ? input.tool_input : {};
if (!sessionDirName(input.session_id)) noOpinion();

const root = projectRoot(input.cwd);
if (!emberdoorInitialised(root)) noOpinion();
// A relative path is relative to the session's working directory, which may sit below the root.
const base = typeof input.cwd === 'string' && input.cwd ? path.resolve(input.cwd) : root;

let target = '';
if (tool === 'Read' || tool === 'Write' || tool === 'Edit') target = ti.file_path;
else if (tool === 'NotebookEdit') target = ti.notebook_path;
else if (tool === 'Grep' && typeof ti.path === 'string' && ti.path) {
  try {
    if (fs.statSync(path.resolve(base, ti.path)).isFile()) target = ti.path;
  } catch { /* a path that does not exist was not read */ }
}

if (typeof target === 'string' && target) {
  // M100 (REQ-BENCH-E-005): the file is also credited in the ledger of the project root it lives
  // in, which differs from the session's when the agent works in a sibling worktree or a subagent
  // changes directory. guard-write looks in both.
  const abs = path.resolve(base, target);
  for (const r of fileRoots(root, abs)) markKnown(r, input.session_id, abs);
}
noOpinion();
