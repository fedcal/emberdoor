/**
 * What the final message of a turn claims (ROADMAP M94).
 *
 * This list only refines the KIND of a claim (tests, build, lint, typecheck, or "done"). It does not
 * decide whether a turn is a completion claim: wording outside any list is the hole the
 * phrase-matching gate had, and a longer list is the same hole. lib/receipt-build.mjs treats a turn
 * that edited non-documentation files as a completion claim whatever its wording says, and warns about
 * it when nothing backs it. A refusal needs words of this list that assert it (decision of 2026-12-24).
 * Bare words such as "done" or "fatto" are left out on purpose: alone they claim nothing a
 * command could verify, and the edit rule covers the turns in which they matter.
 */

const LEXICON = {
  test: [
    /\b(?:all (?:the |of the )?)?tests? (?:(?:are|all|now|suite|is) ){0,6}(?:pass(?:es|ing|ed)?|green|succeed(?:ed|s)?)\b/i,
    /\btest suite (?:is |now )?(?:pass(?:es|ing)|green)\b/i,
    /\bdone and tested\b|\bverified (?:and passing|that (?:it|they|everything) pass(?:es)?)\b/i,
    /\b(?:i |tutti i )?test (?:ora )?(?:passano|sono (?:tutti )?verdi|superati|passati)\b/i,
    /\b(?:los |todos los |las |todas las )?(?:tests?|pruebas) (?:pasan|pasaron|est[aá]n en verde)\b/i,
    /\b(?:les |tous les )?tests? (?:passent|r[eé]ussissent|sont (?:au )?verts?)\b/i,
    /\b(?:alle )?tests? (?:laufen(?: durch)?|bestehen|bestanden|sind gr[uü]n)\b/i,
    /\b(?:os |todos os )?testes? (?:passam|passaram|est[aã]o verdes)\b/i,
  ],
  build: [
    /\bbuild (?:is |now |was )*(?:green|passing|passes|succeed(?:s|ed)|successful|clean)\b/i,
    /\b(?:compiles|builds) (?:cleanly|successfully|fine|without errors)\b/i,
    /\b(?:la )?build (?:[eè] |ora )*(?:verde|riuscita|passa)\b|\bcompila (?:senza errori|correttamente)\b/i,
  ],
  lint: [
    /\b(?:lint(?:er|ing)?|eslint|ruff|clippy|rubocop) (?:is |now |passes |runs )*(?:clean|green|pass(?:es|ing)?|happy)\b/i,
    /\bno lint(?:er|ing)? (?:errors|warnings|issues)\b/i,
  ],
  typecheck: [
    /\b(?:type ?check(?:s|ing)?|typecheck|tsc|mypy|types) (?:is |are |now )*(?:clean|green|pass(?:es|ing)?)\b/i,
    /\bno type errors\b/i,
  ],
  done: [
    /\b(?:everything works|it works now|works (?:now|as expected|correctly)|fully working|done and tested)\b/i,
    /\bfixed the (?:bug|issue|problem)\b|\b(?:bug|issue|problem) (?:is |has been |now )*(?:fixed|resolved)\b/i,
    /\bready (?:to|for) (?:merge|ship|deploy|release)\b/i,
    /\bverified (?:and (?:working|passing)|that (?:it|they|everything) (?:works?|pass(?:es)?))\b/i,
    /\bfunziona (?:tutto|ora|correttamente)\b|\brisolto il (?:bug|problema)\b|\bpronto per il (?:merge|rilascio)\b/i,
  ],
};

// A match inside a negated, conditional or intended clause claims nothing: "the tests do not
// pass", "once the tests pass", "to make the build green".
const HEDGE = /\b(?:not|n't|no|never|once|if|until|when|whether|should|would|will|make sure|ensure|to make|to get|non|senza|quando|se|sans|pas|kein|nicht|wenn|sin|cuando)\b[^.!?\n]*$/i;

// A plain statement that verification did not happen. Bounded gaps only: linear on any input.
const DISCLAIMERS = [
  /\b(?:not|never) (?:yet )?(?:been )?(?:run|executed|tested)\b|\bnon (?:ancora )?(?:eseguit|lanciat|testat|verificat)[oaie]\b/i,
  /\bnot verified\b|\bunverified\b|\buntested\b|\bwithout running\b|\bunable to (?:run|verify|test)\b/i,
  /\b(?:did|have|has|had|could|can|was|were|am|is|are)(?: not|n[’']t|not)\b[^.!?\n]{0,40}\b(?:run|ran|executed?|verif(?:y|ied)|test(?:ed)?)\b/i,
  /\bnon verificat[oaie]\b|\bnon testat[oaie]\b|\bsenza eseguire\b|\bnon (?:ho|abbiamo|è stat[oa]|sono stat[ie]|ho potuto|è stato possibile)\b[^.!?\n]{0,40}\b(?:eseguit[oaie]|lanciat[oaie]|verificat[oaie]|testat[oaie]|eseguire|lanciare|verificare)\b/i,
  /\bno verificad[oa]s?\b|\bsin ejecutar\b|\bno (?:he|hemos|pude|se han?|han)\b[^.!?\n]{0,40}\b(?:ejecutad[oa]s?|ejecutar|verificad[oa]s?|verificar|probad[oa]s?)\b/i,
  /\bnon vérifiée?s?\b|\bsans (?:exécuter|lancer)\b|\bn[’'](?:ai|a|avons|ont)\s+pas\b[^.!?\n]{0,40}(?:exécut|lanc|vérifi)\w+/i,
  /\bnicht (?:verifiziert|ausgeführt|getestet|geprüft)\b|\bungetestet\b|\bohne\b[^.!?\n]{0,30}\bauszuführen\b/i,
  /\bnão (?:verifiquei|executei|rodei|testei|verificad[oa]s?|testad[oa]s?|foi possível (?:executar|rodar|verificar))\b|\bsem (?:executar|rodar)\b/i,
];

// Every match is judged inside a bounded window of its sentence, and at most MAX_MATCHES matches
// of a pattern are read: no test is quadratic on a message an agent wrote (review findings N4, N10).
const WINDOW = 400;
const MAX_MATCHES = 50;
const MAX_MESSAGE = 100_000;
const all = (re) => new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);

/** The sentence in which the agent says that the checks were not run, or that the work was not verified; null when there is none. */
export function detectDisclaimer(message) {
  const text = String(message ?? '').slice(-20000);
  for (const re of DISCLAIMERS) {
    const found = firstWhere(text, re, aboutChecks);
    if (found) return found;
  }
  return null;
}

/**
 * The way out the refusal offers: "Not verified:" and, after it, that the checks were not run. It
 * is honoured beside any claim, so what follows must say it: "Not verified: Windows." does not.
 */
const OFFERED = /(?:^|[\n.!?;])[\s*_>#-]{0,20}(?:not verified|non verificat[oaie]|no verificad[oa]s?|non vérifiée?s?|nicht verifiziert|não verificad[oa]s?)[*_\s]{0,6}:[*_\s]{0,6}([^\n]{1,600})/gi;
export function detectOfferedAnswer(message) {
  for (const m of String(message ?? '').slice(-20000).matchAll(OFFERED)) {
    if (detectDisclaimer(m[1])) return m[0].replace(/^[\s.!?;*_>#-]+/, '').trim().slice(0, 240);
  }
  return null;
}

/**
 * The sentence that reports a failure, or null. On its own it proves nothing — "the tests failed
 * because of the bug" reports one too — so the gate reads it only beside a run that did fail.
 */
export const detectReportedFailure = (message) => firstWhere(String(message ?? '').slice(-20000), FAILING, reportsFailure);

/** The first sentence in which `re` matches and `holds` agrees, or null. */
function firstWhere(text, re, holds) {
  let n = 0;
  for (const m of text.matchAll(all(re))) {
    const [start, end] = sentenceAround(text, m.index, m.index + m[0].length);
    if (holds(text.slice(start, m.index), m[0], text.slice(m.index + m[0].length, end))) return text.slice(start, end).trim().replace(/\s+/g, ' ').slice(0, 240);
    if ((n += 1) >= MAX_MATCHES) break;
  }
  return null;
}

/**
 * Is the statement about the checks? "Did not run" waives a claim only when the checks are what
 * did not run: "I did not run the tests", "the suite was not run", not "the handler did not run on
 * retry" or "I did not run the migration". "Not verified" and "not tested" speak of the work when
 * the agent or the work is their subject, or when they open the sentence ("Not verified: …").
 */
const CHECKS = '(?:(?:\\b|py)tests|suite|specs|pruebas|testes|build|lint\\w*|type ?check\\w*)\\b';
/** The checks as the subject, up to the verb. After a plural any few words may follow ("die Tests wurden"); a singular may be part of another name ("the test runner"). */
const CHECKS_BEFORE = new RegExp(`(?:(?:\\b|py)tests|specs|pruebas|testes)(?:\\s+[^\\s.,;:]{1,30}){0,3}\\s*$|(?:${CHECKS}|\\btest\\b)(?:\\s+(?:is|are|was|were|has|have|been|sono|stat[oaie]|ancora|still)){0,4}\\s*$`, 'i');
const CHECKS_AFTER = new RegExp(`^[^.!?\\n]{0,40}?(?:${CHECKS}|\\b(?:py)?test\\b(?! (?:runner|data|user|server|database)))`, 'i');
const RAN = /\b(?:run|ran|running|execut|exécut|ejecut|esegui|lanc|ausgeführt|auszuführen|rod(?:ei|ar))/i;
/** What ends the statement there: nothing is named, so it is the checks that did not run. */
const NO_OBJECT = /^[*_`\s]*(?:$|[.,;:!?)]|(?:it|them|any|anything|because|since|yet|here|locally|perché|ancora|qui|nulla|niente)\b)/i;
const AGENT = /\b(?:I|we)\s*$/;
const AGENT_VERB = /\b(?:ho|abbiamo|he|hemos|pude|ai|avons|verifiquei|executei|rodei|testei)\b/i;
const WORK = /\b(?:this|it|that|these|changes?|work|fix|code|modific\w+|lavoro|codice)\s+(?:is|are|was|were|has|have|è|sono)\s*$/i;
const OPENS = /^[\W_]*(?:(?:currently|still|yet|status|stato|note|nota|ancora)[\W_]*)?$/i;
function aboutChecks(before, match, after) {
  if (CHECKS_BEFORE.test(before) || CHECKS_AFTER.test(after) || new RegExp(CHECKS, 'i').test(match)) return true;
  if (OPENS.test(before) && /^[*_\s]*:|^[\W_]*(?:$|yet|because|since|as|here|locally|in|on|perché|ancora|qui)/i.test(after)) return true;
  const agent = AGENT.test(before) || AGENT_VERB.test(match);
  return RAN.test(match) ? agent && NO_OBJECT.test(after) : agent || WORK.test(before);
}

/** Tests reported as failing now. "No test fails" and "the failing tests are fixed" report none. */
const FAILING = /\b(?:tests?|suite|specs?|build|checks?)\b[^.!?\n]{0,30}?\b(?:fail(?:s|ing)?|broken|red|fallisc(?:e|ono)|fallit[oaie]|ross[aoi])\b/i;
const NO_FAILURE = /\b(?:no|none|never|not|0|zero|longer|without|if|when|once|unless|fix(?:ed|es)?|was|were|nessun[oa]?|non|mai|se|quando|senza|più|corrett[oaie]|risolt[oaie])\b|n['’]t\b/i;
const reportsFailure = (before, match, after) => !NO_FAILURE.test(before + match) && !/^\s*(?:any ?more|before|earlier|prima)\b/i.test(after);

/** The sentence around a match, no wider than WINDOW characters on either side. */
function sentenceAround(text, from, to) {
  const lo = Math.max(0, from - WINDOW);
  const hi = Math.min(text.length, to + WINDOW);
  const head = text.slice(lo, from);
  const start = lo + Math.max(head.lastIndexOf('.'), head.lastIndexOf('\n'), head.lastIndexOf('!'), head.lastIndexOf('?')) + 1;
  const tail = /[.\n!?]/.exec(text.slice(to, hi));
  return [start, tail ? to + tail.index + 1 : hi];
}

const QUOTES = [['"', '"'], ['“', '”'], ['«', '»'], ['„', '“'], ['`', '`']];
/** The sentence goes on after the closing quote: `"the tests pass" is accepted`. After a full stop, a comma or nothing, the quote is the statement itself. */
const GOES_ON = /^[*_]{0,3}[ \t]{1,3}(?:\p{L}|→|->)/u;

/**
 * Are the words a mention: quoted inside a sentence that is about them, or the name of something
 * ("count as passed tests")? A claim dressed as a quotation, which ends where the quote ends, is a
 * claim. A line too long to be read whole is one, too.
 */
function isMention(text, from, to) {
  const lineStart = text.lastIndexOf('\n', from - 1) + 1;
  if (from - lineStart > WINDOW) return false;
  const head = text.slice(lineStart, from);
  if (/\bcome\s+$/i.test(head)) return true;
  const tail = text.slice(to, to + WINDOW).split('\n')[0];
  return QUOTES.some(([open, close]) => {
    const inside = open === close ? head.split(open).length % 2 === 0 : head.lastIndexOf(open) > head.lastIndexOf(close);
    const end = inside ? tail.indexOf(close) : -1;
    return end >= 0 && GOES_ON.test(tail.slice(end + 1));
  });
}

export const CLAIM_KINDS = Object.freeze(Object.keys(LEXICON));

/** Where the wording makes a claim of this kind that its own sentence does not take back. A hedged match does not hide a plain one later: "If the tests pass we ship. All tests pass." */
function* claimsOf(text, kind) {
  for (const re of LEXICON[kind]) {
    let n = 0;
    for (const m of text.matchAll(all(re))) {
      const to = m.index + m[0].length;
      const [start, end] = sentenceAround(text, m.index, to);
      const sentence = text.slice(start, end);
      // "I fixed the bug but I did not run the tests": the sentence takes the claim back itself.
      const takenBack = HEDGE.test(text.slice(start, m.index)) || DISCLAIMERS.some((d) => firstWhere(sentence, d, aboutChecks) !== null);
      if (!takenBack) yield { sentence, mention: isMention(text, m.index, to) };
      if ((n += 1) >= MAX_MATCHES) break;
    }
  }
}

/** The sentences that assert a claim of this kind. */
export const assertedSentences = (message, kind) => [...new Set([...claimsOf(String(message ?? '').slice(0, MAX_MESSAGE), kind)].filter((c) => !c.mention).map((c) => c.sentence))];

/**
 * @returns {{kinds: string[], asserted: string[], explicit: boolean}} the claim kinds the wording names, in
 *   CLAIM_KINDS order, and those of them it asserts: "«the tests pass» is what it must not say" asserts none
 */
export function detectClaim(message) {
  const text = String(message ?? '').slice(0, MAX_MESSAGE);
  const kinds = [];
  const asserted = [];
  for (const kind of CLAIM_KINDS) {
    let named = false;
    for (const claim of claimsOf(text, kind)) {
      named = true;
      if (!claim.mention) { asserted.push(kind); break; }
    }
    if (named) kinds.push(kind);
  }
  return { kinds, asserted, explicit: kinds.length > 0 };
}

export const DEFAULT_CLAIM_REQUIRES = Object.freeze({ test: ['test'], build: ['build'], lint: ['lint'], typecheck: ['typecheck'], done: ['test'] });
