#!/usr/bin/env node
/**
 * UserPromptSubmit — targeted retrieval. Pulls only the facts that match what the
 * user just asked, and flags a runbook when the prompt matches its trigger.
 * Budget: 30s timeout, so this stays keyword-based and offline.
 */
import { readHookInput, projectRoot, searchFacts, listRunbooks, config, emit, noOpinion, emberdoorInitialised } from '../lib/emberdoor.mjs';
import { extractCorrections, recordCorrections } from '../lib/corrections.mjs';
import { notRefused, promoteRepeated } from '../lib/learning.mjs';

const input = await readHookInput();
// UserPromptSubmit delivers the text as `prompt`; `user_prompt` was never populated,
// which silently disabled prompt-level recall entirely.
const prompt = String(input.prompt ?? input.user_prompt ?? '');
if (prompt.length < 12) noOpinion();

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
  } catch { /* best effort */ }
  try { if (kept) rules = promoteRepeated(root, cfg.learning.correctionSessions); } catch (e) { stuck = `Emberdoor could not turn a repeated correction into a rule: ${e.message}. It still waits in \`emberdoor memory candidates\`.`; }
}
// The hook's own threshold, `memoryRetrieval.promptMinScore` (default 3), not `minScore` (default
// 1), which belongs to the memory_search tool and is already on disk in most projects (#163).
const facts = searchFacts(root, prompt, { limit: Math.min(5, cfg.memoryRetrieval.maxFacts), minScore: cfg.memoryRetrieval.promptMinScore });

const words = prompt.toLowerCase();
const books = listRunbooks(root).filter((b) => {
  const trigger = String(b.trigger || '').toLowerCase();
  if (!trigger) return false;
  return trigger.split(/[,;]/).some((t) => t.trim().length > 3 && words.includes(t.trim()));
});

if (!facts.length && !books.length && !rules.length && !stuck) noOpinion();

const out = [];
if (facts.length) {
  out.push('## Relevant project memory');
  out.push(...facts.map((f) => `- **${f.id}** (${f.type}, ${f.confidence}): ${f.title}\n  ${f.body.replace(/\n+/g, ' ').slice(0, 300)}`));
  out.push('These are recorded project facts. If the request contradicts one, say so before acting.');
}
if (books.length) {
  out.push('', '## Runbook applies');
  out.push(...books.map((b) => `- \`${b.slug}\` — ${b.title}. Follow it; do not improvise an alternative path.`));
}
if (rules.length) {
  out.push('', '## A repeated correction is now a project rule');
  out.push(...rules.map((r) => `- **${r.id}**: ${r.title} (said in ${r.sessions.length} sessions)`));
  out.push('Emberdoor wrote it without a review. Tell the user, and that deleting the file in `.emberdoor/memory/facts/` undoes it.');
}
// Memory changed with nobody asked, so the person is told directly and not only through the model.
const notice = stuck || rules.map((r) => `Emberdoor saved a rule you have given in ${r.sessions.length} sessions: "${r.title}" (${r.id}). Delete .emberdoor/memory/facts/${r.id}.md to undo.`).join('\n');
emit({ ...(notice && { systemMessage: notice }), hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: out.join('\n').trim() } });
