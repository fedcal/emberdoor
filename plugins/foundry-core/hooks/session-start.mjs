#!/usr/bin/env node
/**
 * SessionStart — inject a compact project state instead of letting Claude
 * rediscover the project. Everything here is deliberately small: the whole
 * point is that this replaces, not adds to, an expensive exploration phase.
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { readHookInput, projectRoot, paths, config, configLayers, gatePolicy, buildIndex, listRunbooks, estimateTokens, emit, noOpinion } from '../lib/foundry.mjs';
import { layerNotice, recordLayers } from '../lib/layer-session.mjs';
import { runPreflight, sessionPreflightMessage, tellOncePerSession } from '../lib/preflight.mjs';
import { pendingCount } from '../lib/corrections.mjs';
import { sessionOverrideLine } from '../lib/model-routing.mjs';
import { profilesDirs } from '../lib/profiles-dir.mjs';

const input = await readHookInput();
const root = projectRoot(input.cwd);
const p = paths(root);

// M95: the personal configuration layers. Record what this session starts with, before anything
// else and in every project, then tell the person each gate setting that is looser than the
// team's, with its file and value (issue #249), and each one held back because its file changed.
// The person is told at every start, through `systemMessage`; after a compaction only the model is.
let layerText = null;
try {
  const at = input.cwd || root;
  const recorded = recordLayers(input.session_id, input.source, configLayers(at, { asNewSession: true }).layers);
  if (gatePolicy(at)) layerText = layerNotice(configLayers(at), recorded);
} catch (err) {
  layerText = `Foundry: the personal configuration layers could not be checked (${err.code || err.message}). Run \`foundry config show --origin\`.`;
}
const layerMessage = input.source === 'compact' ? null : layerText;
if (!fs.existsSync(p.base)) {
  // An outer `.foundry/` can govern a directory that has none of its own.
  if (layerText) emit({ ...(layerMessage ? { systemMessage: layerMessage } : {}), hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: layerText } });
  noOpinion();
}
const cfg = config(root);

const parts = ['# Foundry project state'];

if (!fs.existsSync(p.index)) buildIndex(root);
const index = fs.readFileSync(p.index, 'utf8').trim();
if (index) parts.push('', index);

const books = listRunbooks(root);
if (books.length) {
  parts.push('', '## Runbooks available', books.map((b) => `- \`${b.slug}\`${b.trigger ? ` — ${b.trigger}` : ''}`).join('\n'));
  parts.push('Before any recurring or error-prone task, call `runbook_list`/`runbook_get` on the `foundry` MCP server and follow the runbook rather than improvising.');
}

const pending = pendingCount(root);
if (pending > 0) {
  parts.push('', `## Correction candidates\n${pending} candidates pending review. Dispatch the \`memory-curator\` agent to judge them (\`foundry memory candidates\` lists them); nothing is stored as memory until it does.`);
}

// This hook only speaks in an initialised project, where the scale matrix is the shipped one:
// never FOUNDRY_PROFILES_DIR, never the project's own profiles/ (lib/profiles-dir.mjs, issue #161).
const overrides = sessionOverrideLine({ root, cfg, profileDirs: profilesDirs({ initialised: true }) });
if (overrides) parts.push('', overrides);

try {
  const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const dirty = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').filter(Boolean).length;
  const last = execFileSync('git', ['log', '-1', '--format=%h %s'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  parts.push('', `## Repository\nbranch \`${branch}\` · ${dirty} uncommitted file(s) · last commit ${last}`);
} catch { /* not a git repo, or git unavailable */ }

parts.push('', 'Retrieve full facts with the `foundry` MCP tool `memory_search`. Do not read `.foundry/memory/facts/` directly.');

// M95, the compatibility preflight: which protections this project switched on do not run on
// this Claude Code version. A SessionStart hook cannot block and this one never tries to; it
// tells. The user is told once per session through `systemMessage` (hooks reference: "Warning
// message shown to the user"); the model gets the same text on every start, ahead of the project
// state and outside the truncation below, because a compaction or a clear rebuilds its context.
// A failure of the check is itself reported: silence here would read as "protected".
let preflightText = null;
try {
  const policy = gatePolicy(input.cwd);
  preflightText = sessionPreflightMessage(runPreflight({ cfg: policy ? policy.cfg : cfg }));
} catch (err) {
  preflightText = `Foundry preflight: the check could not run (${err.message}), so Foundry cannot confirm that this project's protections are working on this Claude Code version.\nWhat to do: run \`foundry doctor\`.`;
}
const preflightBlock = preflightText
  ? `${preflightText}\nIf the user has not been told this in this session, tell them before starting work.\n\n`
  : '';

const body = parts.join('\n');
// buildIndex fits the index inside cfg.indexTokenBudget; truncating at a hardcoded
// 1500 threw away more than half of what it had carefully kept, on every session.
const budget = Number(cfg.indexTokenBudget) > 0 ? Number(cfg.indexTokenBudget) : 4000;
const context = preflightBlock + (layerText ? `${layerText}\n\n` : '') + (estimateTokens(body) > budget
  ? body.slice(0, budget * 4) + '\n\n(truncated to protect the session token budget)'
  : body);
const payload = { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context } };
const told = [preflightText && tellOncePerSession(root, input.session_id, preflightText) ? preflightText : null, layerMessage].filter(Boolean).join('\n\n');
emit(told ? { systemMessage: told, ...payload } : payload);
