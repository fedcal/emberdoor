/**
 * How much of a fact the prompt hook shows. Which facts are found is `searchFacts`' decision and is not
 * changed here, so no rule is lost. A shared word proves little by itself, and many matches are chance:
 * those are given in one line, the title, which states the rule. A fact whose match is unlikely to be
 * chance is given with its text.
 */
import { activeFacts, startsAWord, PROMPT_CONTEXT_MIN_SCORE, YOUNG_MEMORY_FACTS, GROWN_MEMORY_FACTS } from './emberdoor.mjs';

/** An identifier is evidence enough only while at most this many facts hold it. */
const FEW_FACTS = 5;
/** A prompt with at most this many words to search for has nothing else to match. */
const SHORT_PROMPT_WORDS = 2;
/** The evidence two or more words must add up to: `BASE + PER_MEMORY ln(facts) + PER_PROMPT ln(words)`. */
const BASE = -3;
const PER_MEMORY = 0.5;
const PER_PROMPT = 2;

const trimmed = (word) => word.replace(/^[._-]+|[._-]+$/g, '');
const textOf = (f) => `${f.title || ''} ${Array.isArray(f.tags) ? f.tags.join(' ') : ''} ${f.body || ''}`.toLowerCase();

/** Words that name one thing: `file_name.mjs`, `claude.ai`, `SubagentStop`, `sha256`. */
function identifiers(prompt) {
  const words = prompt.split(/[^A-Za-z0-9_.-]+/).map(trimmed);
  return new Set(words.filter((w) => /[A-Za-z]{2}[._][A-Za-z]{2}|[a-z][A-Z]|[A-Za-z]\d|\d[A-Za-z]/.test(w)).map((w) => w.toLowerCase()));
}

/**
 * `found` (the search's answer, best first) with `full` set on the facts whose match is strong, followed,
 * while there is room, by facts that hold an identifier of the prompt only in their text (not when
 * `minScore` was raised to make the hook quieter).
 * `searched` is the prompt without its function words.
 */
export function weighMatches(root, { prompt, searched, found, limit, minScore }) {
  const facts = activeFacts(root);
  const texts = new Map(facts.map((f) => [f.id, textOf(f)]));
  const words = [...new Set(searched.toLowerCase().split(/[^a-z0-9à-ÿ_.-]+/).map(trimmed).filter((w) => w.length > 2))];
  const holders = new Map(words.map((w) => [w, new Set(facts.filter((f) => startsAWord(texts.get(f.id), w)).map((f) => f.id))]));
  const names = [...identifiers(prompt)].filter((n) => holders.has(n) && holders.get(n).size <= FEW_FACTS);
  // Nothing is asked of a young memory, and all of it of a grown one, in equal steps between the two.
  const grown = Math.min(1, Math.max(0, (facts.length - YOUNG_MEMORY_FACTS) / (GROWN_MEMORY_FACTS - YOUNG_MEMORY_FACTS)));
  const needed = grown * (BASE + PER_MEMORY * Math.log(facts.length || 1) + PER_PROMPT * Math.log(words.length || 1));
  const strong = (fact) => {
    const shared = words.filter((w) => holders.get(w).has(fact.id));
    const evidence = shared.reduce((sum, w) => sum + Math.log((facts.length + 1) / (holders.get(w).size + 0.5)), 0);
    // One word counts for less as the memory grows, and for nothing in a grown one.
    const counted = shared.length >= 2 ? evidence : evidence * (1 - grown);
    return words.length <= SHORT_PROMPT_WORDS || names.some((n) => holders.get(n).has(fact.id)) || counted >= needed;
  };
  const listed = new Set(found.map((f) => f.id));
  const named = minScore > PROMPT_CONTEXT_MIN_SCORE ? []
    : facts.filter((f) => !listed.has(f.id) && names.some((n) => holders.get(n).has(f.id)));
  return [...found, ...named].slice(0, limit).map((f) => ({ ...f, full: strong(f) }));
}
