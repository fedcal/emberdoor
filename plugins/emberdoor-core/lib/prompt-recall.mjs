/**
 * What the UserPromptSubmit hook adds to one prompt. One function, called by the hook
 * (hooks/prompt-context.mjs) and by `emberdoor tokens --budget` (lib/token-overhead.mjs), so the
 * figure that is published is computed by the code that runs.
 */
import { listRunbooks, searchFacts } from './emberdoor.mjs';
import { contentWords } from './function-words.mjs';

/** The hook says nothing about a prompt shorter than this. */
export const MIN_PROMPT_CHARS = 12;
const MAX_FACTS = 5;
const MAX_BODY_CHARS = 300;

function matchingRunbooks(root, prompt) {
  const words = prompt.toLowerCase();
  return listRunbooks(root).filter((b) => {
    const trigger = String(b.trigger || '').toLowerCase();
    if (!trigger) return false;
    return trigger.split(/[,;]/).some((t) => t.trim().length > 3 && words.includes(t.trim()));
  });
}

/** The text injected before `prompt` in the project at `root`, '' when the hook stays silent, and the ids of the facts in it. */
export function recallFor(root, prompt, cfg) {
  if (prompt.length < MIN_PROMPT_CHARS) return { text: '', ids: [] };
  // The hook's own threshold, `memoryRetrieval.promptMinScore` (default 3), not `minScore` (default
  // 1), which belongs to the memory_search tool and is already on disk in most projects (#163).
  const facts = searchFacts(root, contentWords(prompt), { limit: Math.min(MAX_FACTS, cfg.memoryRetrieval.maxFacts), minScore: cfg.memoryRetrieval.promptMinScore, strict: true });
  const books = matchingRunbooks(root, prompt);
  const factLines = facts.length ? [
    '## Relevant project memory',
    ...facts.map((f) => `- **${f.id}** (${f.type}, ${f.confidence}): ${f.title}\n  ${f.body.replace(/\n+/g, ' ').slice(0, MAX_BODY_CHARS)}`),
    'These are recorded project facts. If the request contradicts one, say so before acting.',
  ] : [];
  const bookLines = books.length ? [
    '', '## Runbook applies',
    ...books.map((b) => `- \`${b.slug}\` — ${b.title}. Follow it; do not improvise an alternative path.`),
  ] : [];
  return { text: [...factLines, ...bookLines].join('\n'), ids: facts.map((f) => String(f.id)) };
}

export const recallText = (root, prompt, cfg) => recallFor(root, prompt, cfg).text;
