#!/usr/bin/env node
/**
 * SessionStart — inject a compact project state instead of letting Claude
 * rediscover the project. Everything here is deliberately small: the whole
 * point is that this replaces, not adds to, an expensive exploration phase.
 */
import fs from 'node:fs';
import path from 'node:path';
import { readHookInput, projectRoot, paths, config, configLayers, gatePolicy, indexText, refusedState, listRunbooks, estimateTokens, emit, noOpinion } from '../lib/emberdoor.mjs';
import { layerNotice, recordLayers } from '../lib/layer-session.mjs';
import { logLevelChanges } from '../lib/level-log.mjs';
import { runPreflight, sessionPreflightMessage, tellOncePerSession } from '../lib/preflight.mjs';
import { pendingCount } from '../lib/corrections.mjs';
import { sessionOverrideLine } from '../lib/model-routing.mjs';
import { profilesDirs } from '../lib/profiles-dir.mjs';
import { runGit } from '../lib/safe-git.mjs';
import { currentProduct } from '../lib/plugins.mjs';
import { projectServerIsOurs } from '../lib/own-entries.mjs';
import { folderNote } from '../lib/state-folder-rules.mjs';
import { stateBases, stateName } from '../lib/state-folders.mjs';
import { permissionRules, renamedRulesMessage, settingsFiles } from '../lib/renamed-rules.mjs';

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
  layerText = `Emberdoor: the personal configuration layers could not be checked (${err.code || err.message}). Run \`emberdoor config show --origin\`.`;
}
const layerMessage = input.source === 'compact' ? null : layerText;
if (!fs.existsSync(p.base)) {
  // An outer `.emberdoor/` can govern a directory that has none of its own.
  if (layerText) emit({ ...(layerMessage ? { systemMessage: layerMessage } : {}), hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: layerText } });
  noOpinion();
}
const cfg = config(root);
// M97: a security level that is not what it was goes to the local log. Never a reason to say less than the rest.
try { logLevelChanges(root); } catch { /* `emberdoor doctor` reads the levels itself */ }

const parts = ['# Emberdoor project state'];

const refused = refusedState(root);
if (refused.length) {
  parts.push('', '## Emberdoor cannot store its state in this project', ...refused.map((r) => `- ${r}`),
    'The gates still decide, but what they and the action ledger record there is lost, and facts and runbooks outside the project are not read. Tell the user.');
}
const index = indexText(root).trim();
if (index) parts.push('', index);

const books = listRunbooks(root);
if (books.length) {
  parts.push('', '## Runbooks available', books.map((b) => `- \`${b.slug}\`${b.trigger ? ` — ${b.trigger}` : ''}`).join('\n'));
  parts.push('Before any recurring or error-prone task, call `runbook_list`/`runbook_get` on the `emberdoor` MCP server and follow the runbook rather than improvising.');
}

const pending = pendingCount(root);
if (pending > 0) {
  parts.push('', `## Correction candidates\n${pending} candidates pending review. None of them is memory. Dispatch the \`memory-curator\` agent to sort them (\`emberdoor memory candidates\` lists them), show the user each one it returns in its own words, and send back only those that got their explicit yes. One that holds a secret or weakens a protection is never written: name it as dropped, without repeating the secret. Only a harmless preference (language, format, naming, tool) is written without a yes, by a hook, after the number of sessions set by \`learning.correctionSessions\`.`);
}

// This hook only speaks in an initialised project, where the scale matrix is the shipped one:
// never EMBERDOOR_PROFILES_DIR, never the project's own profiles/ (lib/profiles-dir.mjs, issue #161).
const overrides = sessionOverrideLine({ root, cfg, profileDirs: profilesDirs({ initialised: true }) });
if (overrides) parts.push('', overrides);

try {
  const branch = runGit(root, ['rev-parse', '--abbrev-ref', 'HEAD']).trim();
  const last = runGit(root, ['log', '-1', '--no-patch', '--format=%h %s']).trim();
  // No count of changed files: `git status` can start a filter the project names (lib/safe-git.mjs).
  parts.push('', `## Repository\nbranch \`${branch}\` · last commit ${last}`);
} catch { /* not a git repo, or git unavailable */ }

parts.push('', `Retrieve full facts with the \`emberdoor\` MCP tool \`memory_search\`. Do not read \`${stateName(root)}/memory/facts/\` directly.`);

// M95, the compatibility preflight: which protections this project switched on do not run on
// this Claude Code version. A SessionStart hook cannot block and this one never tries to; it
// tells. The user is told once per session through `systemMessage` (hooks reference: "Warning
// message shown to the user"); the model gets the same text on every start, ahead of the project
// state and outside the truncation below, because a compaction or a clear rebuilds its context.
// A failure of the check is itself reported: silence here would read as "protected".
let preflightText = null;
try {
  const policy = gatePolicy(input.cwd);
  preflightText = sessionPreflightMessage(runPreflight({ cfg: policy ? policy.cfg : cfg, root }));
} catch (err) {
  preflightText = `Emberdoor preflight: the check could not run (${err.message}), so Emberdoor cannot confirm that this project's protections are working on this Claude Code version.\nWhat to do: run \`emberdoor doctor\`.`;
}
// Permission rules a rename left behind (lib/renamed-rules.mjs): said on the same channel.
let rulesText = null;
try {
  const files = settingsFiles({ cwd: input.cwd || root, projectDir: process.env.CLAUDE_PROJECT_DIR || null });
  rulesText = renamedRulesMessage(permissionRules(files), currentProduct(), { server: projectServerIsOurs(root) });
} catch { /* the connector gate reads the same rules on every call and asks when it cannot */ }
// A second state folder tightens the project without anybody having asked for it: say so.
const folders = stateBases(root).map((base) => `\`${path.basename(base)}/\``);
const foldersText = folders.length > 1
  ? `Emberdoor: this project has two state folders, ${folders.join(' and ')}. Every gate uses the stricter value of each setting, and an override or approval counts only when both have it. Memory, runbooks and metrics are read and written in \`${stateName(root)}/\`.\nWhat to do: if one was created by mistake, a person should check it and delete it.`
  : null;
preflightText = [preflightText, rulesText, foldersText].filter(Boolean).join('\n\n') || null;
const preflightBlock = preflightText
  ? `${preflightText}\nIf the user has not been told this in this session, tell them before starting work.\n\n`
  : '';

const body = parts.join('\n');
// buildIndex fits the index inside cfg.indexTokenBudget; truncating at a hardcoded
// 1500 threw away more than half of what it had carefully kept, on every session.
const budget = Number(cfg.indexTokenBudget) > 0 ? Number(cfg.indexTokenBudget) : 4000;
const note = folderNote(root);
const context = preflightBlock + (layerText ? `${layerText}\n\n` : '') + (note ? `${note}\n\n` : '') + (estimateTokens(body) > budget
  ? body.slice(0, budget * 4) + '\n\n(truncated to protect the session token budget)'
  : body);
const payload = { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context } };
const told = [preflightText && tellOncePerSession(root, input.session_id, preflightText) ? preflightText : null, layerMessage].filter(Boolean).join('\n\n');
emit(told ? { systemMessage: told, ...payload } : payload);
