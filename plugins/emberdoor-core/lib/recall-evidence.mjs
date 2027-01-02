/**
 * Which facts have enough evidence to be added to a prompt nobody asked a question with.
 *
 * A word two texts share proves little by itself, and the more facts a project records, the more of
 * them share a word with any prompt by chance. So a fact is added only when what it shares is unlikely
 * to be chance: two different words, weighed by how rare each one is among the project's facts, with
 * more weight asked of a larger memory and of a longer prompt. A single word is enough only when it
 * names one thing (an identifier held by few facts) or when the prompt says hardly anything else. No
 * place is filled for its own sake: a fact far weaker than the best one is left out. In a very young
 * memory most facts are on one subject, so none of this is asked: any shared word counts.
 */
import { activeFacts } from './emberdoor.mjs';
import { contentWords } from './function-words.mjs';

/** Up to this many facts any shared word is enough: most of them are on one subject. */
const YOUNG_MEMORY_FACTS = 10;
/** An identifier is enough by itself only while at most this many facts hold it. */
const FEW_FACTS = 5;
/** A prompt with at most this many content words can be answered by one of them. */
const SHORT_PROMPT_WORDS = 2;
/** The evidence two or more words must add up to: `BASE + PER_MEMORY ln(facts) + PER_PROMPT ln(words)`. */
const BASE = -3;
const PER_MEMORY = 0.5;
const PER_PROMPT = 2;
/** A word found only in the body of a fact is worth this much of one in its title or tags. */
const BODY_SHARE = 0.5;
/** A fact with less than this share of the best one's evidence is not added beside it. */
const NEAR_BEST = 0.5;

const TYPE_WEIGHT = { decision: 1.2, constraint: 1.2 };
const CONFIDENCE_WEIGHT = { high: 1.15, medium: 1, low: 0.8 };
const LETTER = /[a-z0-9à-ÿ]/;

const trimmed = (word) => word.replace(/^[._-]+|[._-]+$/g, '');

/** The different words of a prompt that can be evidence. */
function promptWords(prompt) {
  const words = contentWords(prompt).toLowerCase().split(/[^a-z0-9à-ÿ_.-]+/).map(trimmed);
  return [...new Set(words.filter((w) => w.length > 2 && /[a-zà-ÿ]/.test(w)))];
}

/** Words that name one thing: `file_name.mjs`, `claude.ai`, `SubagentStop`, `sha256`. */
function identifiers(prompt) {
  const words = prompt.split(/[^A-Za-z0-9_.-]+/).map(trimmed);
  return new Set(words.filter((w) => /[A-Za-z]{2}[._][A-Za-z]{2}|[a-z][A-Z]|[A-Za-z]\d|\d[A-Za-z]/.test(w)).map((w) => w.toLowerCase()));
}

/**
 * True when `word` starts a word of `text`: "test" finds "tests" but not "latest". A word of three
 * letters must also end there, or with a plural: "add" does not find "address".
 */
function holds(text, word) {
  for (let i = text.indexOf(word); i !== -1; i = text.indexOf(word, i + 1)) {
    if (i > 0 && LETTER.test(text[i - 1])) continue;
    if (word.length > 3) return true;
    const rest = text.slice(i + word.length, i + word.length + 3);
    if (!LETTER.test(rest.replace(/^e?s/, '').charAt(0))) return true;
  }
  return false;
}

/** What `fact` shares with the words: how much, where, and the score `memory_search` would give it. */
function shared(fact, words) {
  let evidence = 0;
  let score = 0;
  let matched = 0;
  const heads = [];
  for (const { word, weight, inFact } of words) {
    const at = inFact.get(fact);
    if (!at) continue;
    matched += 1;
    evidence += weight * (at.title || at.tags ? 1 : BODY_SHARE);
    score += (at.title ? 3 : 0) + (at.tags ? 2 : 0) + (at.body ? 1 : 0);
    if (at.title || at.tags) heads.push(word);
  }
  const typed = TYPE_WEIGHT[fact.type] ?? 1;
  const sure = CONFIDENCE_WEIGHT[fact.confidence] ?? 1;
  return { fact, matched, heads, evidence, score: score * typed * sure, rank: evidence * typed * sure };
}

/** Each word with the facts that hold it, and its weight: the fewer the facts, the higher. */
function weighed(facts, prompt) {
  const texts = facts.map((fact) => ({
    fact,
    title: String(fact.title || '').toLowerCase(),
    tags: (Array.isArray(fact.tags) ? fact.tags : []).join(' ').toLowerCase(),
    body: String(fact.body || '').toLowerCase(),
  }));
  return promptWords(prompt).map((word) => {
    const inFact = new Map();
    for (const t of texts) {
      const at = { title: holds(t.title, word), tags: holds(t.tags, word), body: holds(t.body, word) };
      if (at.title || at.tags || at.body) inFact.set(t.fact, at);
    }
    return { word, inFact, weight: Math.log((facts.length + 1) / (inFact.size + 0.5)) };
  });
}

/** The facts to add to `prompt`, best first: at most `limit`, each with a score of `minScore` or more. */
export function recalledFacts(root, prompt, { limit, minScore }) {
  const facts = activeFacts(root);
  const words = weighed(facts, prompt);
  if (!words.length) return [];
  const needed = BASE + PER_MEMORY * Math.log(facts.length) + PER_PROMPT * Math.log(words.length);
  const names = identifiers(prompt);
  const young = facts.length <= YOUNG_MEMORY_FACTS;
  const alone = (r) => words.some((w) => w.inFact.has(r.fact)
    && ((names.has(w.word) && w.inFact.size <= FEW_FACTS) || (words.length <= SHORT_PROMPT_WORDS && r.heads.includes(w.word))));
  const enough = (r) => young || (r.matched >= 2 && r.heads.length > 0 && r.evidence >= needed) || alone(r);
  const found = facts.map((f) => shared(f, words))
    .filter((r) => r.matched && r.score >= minScore && enough(r))
    .sort((a, b) => b.rank - a.rank);
  const best = Math.max(0, ...found.map((r) => r.evidence));
  return found.filter((r) => young || r.evidence >= NEAR_BEST * best).slice(0, limit).map((r) => r.fact);
}
