/**
 * What the UserPromptSubmit hook adds to one prompt. One function, called by the hook
 * (hooks/prompt-context.mjs) and by `emberdoor tokens --budget` (lib/token-overhead.mjs), so the
 * figure that is published is computed by the code that runs.
 */
import { activeFacts, listRunbooks, searchFacts } from './emberdoor.mjs';
import { contentWords } from './function-words.mjs';
import { weighMatches } from './recall-evidence.mjs';

/** The hook says nothing about a prompt shorter than this. */
export const MIN_PROMPT_CHARS = 12;
const MAX_FACTS = 5;
const MAX_BODY_CHARS = 300;

function factLine(f) {
  const head = `- **${f.id}** (${f.type}, ${f.confidence}): ${f.title}`;
  return f.full ? `${head}\n  ${f.body.replace(/\n+/g, ' ').slice(0, MAX_BODY_CHARS)}` : head;
}

function matchingRunbooks(root, prompt) {
  const words = prompt.toLowerCase();
  return listRunbooks(root).filter((b) => {
    const trigger = String(b.trigger || '').toLowerCase();
    if (!trigger) return false;
    return trigger.split(/[,;]/).some((t) => t.trim().length > 3 && words.includes(t.trim()));
  });
}

/** The text injected before `prompt` in the project at `root`, or '' when the hook stays silent. */
export function recallText(root, prompt, cfg) {
  if (prompt.length < MIN_PROMPT_CHARS) return '';
  // The hook's own threshold, `memoryRetrieval.promptMinScore` (default 3), not `minScore` (default
  // 1), which belongs to the memory_search tool and is already on disk in most projects (#163).
  const limit = Math.min(MAX_FACTS, cfg.memoryRetrieval.maxFacts);
  const searched = contentWords(prompt);
  const known = activeFacts(root);
  const found = searchFacts(root, searched, { limit, minScore: cfg.memoryRetrieval.promptMinScore, strict: true, known });
  const facts = weighMatches(known, { prompt, searched, found, limit, minScore: cfg.memoryRetrieval.promptMinScore });
  const books = matchingRunbooks(root, prompt);
  const factLines = facts.length ? [
    '## Relevant project memory',
    ...facts.map(factLine),
    'These are recorded project facts. If the request contradicts one, say so before acting.',
    ...(facts.some((f) => !f.full) ? ['Facts shown without text: `memory_search` has it.'] : []),
  ] : [];
  const bookLines = books.length ? [
    '', '## Runbook applies',
    ...books.map((b) => `- \`${b.slug}\` — ${b.title}. Follow it; do not improvise an alternative path.`),
  ] : [];
  return [...factLines, ...bookLines].join('\n');
}
