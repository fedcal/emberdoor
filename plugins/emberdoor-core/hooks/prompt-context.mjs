#!/usr/bin/env node
/**
 * UserPromptSubmit — targeted retrieval. Pulls only the facts that match what the
 * user just asked, and flags a runbook when the prompt matches its trigger.
 * Budget: 30s timeout, so this stays keyword-based and offline.
 */
import { readHookInput, projectRoot, searchFacts, listRunbooks, config, addContext, noOpinion, emberdoorInitialised } from '../lib/emberdoor.mjs';
import { extractCorrections, recordCorrections } from '../lib/corrections.mjs';

const input = await readHookInput();
// UserPromptSubmit delivers the text as `prompt`; `user_prompt` was never populated,
// which silently disabled prompt-level recall entirely.
const prompt = String(input.prompt ?? input.user_prompt ?? '');
if (prompt.length < 12) noOpinion();

const root = projectRoot(input.cwd);
// Correction candidates: store only the matched sentence in gitignored scratch, never a fact.
// Only `memory-curator` may promote one (M09). Failure here must never block the prompt.
if (emberdoorInitialised(root)) {
  try { recordCorrections(root, extractCorrections(prompt)); } catch { /* best effort */ }
}
const cfg = config(root);
// The hook's own threshold, `memoryRetrieval.promptMinScore` (default 3), not `minScore` (default
// 1), which belongs to the memory_search tool and is already on disk in most projects (#163).
const facts = searchFacts(root, prompt, { limit: Math.min(5, cfg.memoryRetrieval.maxFacts), minScore: cfg.memoryRetrieval.promptMinScore });

const words = prompt.toLowerCase();
const books = listRunbooks(root).filter((b) => {
  const trigger = String(b.trigger || '').toLowerCase();
  if (!trigger) return false;
  return trigger.split(/[,;]/).some((t) => t.trim().length > 3 && words.includes(t.trim()));
});

if (!facts.length && !books.length) noOpinion();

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
addContext('UserPromptSubmit', out.join('\n'));
