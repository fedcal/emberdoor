#!/usr/bin/env node
/**
 * UserPromptSubmit — targeted retrieval. Pulls only the facts that match what the
 * user just asked, flags a runbook when the prompt matches its trigger, and names the one
 * discipline of emberdoor-workflow that fits, where that plugin is on.
 * Budget: 30s timeout, so this stays keyword-based and offline.
 */
import { readHookInput, projectRoot, config, configLayers, configState, emit, noOpinion, emberdoorInitialised, paths } from '../lib/emberdoor.mjs';
import { extractCorrections, recordCorrections } from '../lib/corrections.mjs';
import { keyStatus } from '../lib/corrections-key.mjs';
import { mayBecomeRule } from '../lib/harmless.mjs';
import { notRefused, promoteRepeated } from '../lib/learning.mjs';
import { tellOncePerSession } from '../lib/preflight.mjs';
import path from 'node:path';
import { MIN_PROMPT_CHARS, recallText } from '../lib/prompt-recall.mjs';
import { routingHint } from '../lib/discipline-routes.mjs';
import { enabledPluginNames } from '../lib/plugins.mjs';

const input = await readHookInput();
// UserPromptSubmit delivers the text as `prompt`; `user_prompt` was never populated,
// which silently disabled prompt-level recall entirely.
const prompt = String(input.prompt ?? input.user_prompt ?? '');
if (prompt.length < MIN_PROMPT_CHARS) noOpinion();

const root = projectRoot(input.cwd);
const cfg = config(root);
// Correction candidates: store only the matched sentence in gitignored scratch, never a fact.
// `memory-curator` promotes one (M09), and lib/learning.mjs promotes a harmless preference given in
// `learning.correctionSessions` distinct sessions (D72). Failure here must never block the prompt.
let rules = [];
let stuck = '';
if (emberdoorInitialised(root)) {
  let kept = false;
  try {
    const said = notRefused(root, extractCorrections(prompt));
    if (said.length) { recordCorrections(root, said, new Date(), input.session_id); kept = true; }
    // Only a sentence that can become a rule loses something when the sessions cannot be counted.
    if (kept && cfg.learning.correctionSessions > 0 && said.some(mayBecomeRule)) {
      const key = keyStatus();
      if (key.status !== 'ok') stuck = `Emberdoor kept your correction but could not count this session: ${key.reason ?? `${key.file} could not be made`}. Until that is repaired no repeated correction becomes a rule. \`emberdoor doctor\` checks it again.`;
    }
  } catch { /* best effort */ }
  try { if (kept) rules = promoteRepeated(root, cfg.learning.correctionSessions); } catch (e) { stuck = `Emberdoor could not turn a repeated correction into a rule: ${e.message}. It still waits in \`emberdoor memory candidates\`.`; }
}
const factsDir = `${path.relative(root, paths(root).memory).split(path.sep).join('/')}/facts`;
const text = recallText(root, prompt, cfg);
// At most one line, and never for a subagent: its caller has already chosen how the work is done (M93).
let hint = '';
try {
  const { routing } = cfg.disciplines;
  if (emberdoorInitialised(root) && !input.agent_id) hint = routingHint(prompt, { routing, enabled: enabledPluginNames({ root }) });
} catch { /* a hint is never worth a failed prompt */ }
// A team file that stops being readable while the session runs: said once, as at session start (M97).
let unread = '';
try {
  if (emberdoorInitialised(root) && configState(root) === 'unreadable') {
    const why = configLayers(root).uncertain.filter((u) => /cannot be read/.test(u)).map((u) => `Emberdoor: ${u}. \`emberdoor doctor\` checks it again.`).join('\n');
    if (why && tellOncePerSession(root, input.session_id, why)) unread = why;
  }
} catch { /* session start and doctor say it too */ }
if (!text && !rules.length && !stuck && !hint && !unread) noOpinion();

const out = text ? [text] : [];
if (hint) out.push(...(text ? [''] : []), hint);
if (rules.length) {
  out.push('', '## A repeated correction is now a project rule');
  out.push(...rules.map((r) => `- **${r.id}**: ${r.title} (said in ${r.sessions.length} sessions)`));
  out.push(`Emberdoor wrote it without a review. Tell the user, and that deleting the file in \`${factsDir}/\` undoes it.`);
}
// Memory changed with nobody asked, so the person is told directly and not only through the model.
const notice = [unread, stuck || rules.map((r) => `Emberdoor saved a rule you have given in ${r.sessions.length} sessions: "${r.title}" (${r.id}). Delete ${factsDir}/${r.id}.md to undo.`).join('\n')].filter(Boolean).join('\n');
if (unread) out.push('', unread);
emit({ ...(notice && { systemMessage: notice }), hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: out.join('\n').trim() } });
