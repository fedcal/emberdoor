/**
 * What the final message of a turn claims (ROADMAP M94).
 *
 * This list only refines the KIND of a claim (tests, build, lint, typecheck, or "done"). It is
 * not what decides whether a turn is a completion claim: wording outside any list is the hole
 * the phrase-matching gate had, and a longer list is the same hole. lib/receipt-build.mjs treats
 * a turn that edited non-documentation files as a completion claim whatever its wording says.
 * Bare words such as "done" or "fatto" are left out on purpose: alone they claim nothing a
 * command could verify, and the edit rule covers the turns in which they matter.
 */

const LEXICON = {
  test: [
    /\b(?:all (?:the |of the )?)?tests? (?:are |all |now |suite (?:is |now )?)*(?:pass(?:es|ing|ed)?|green|succeed(?:ed|s)?)\b/i,
    /\btest suite (?:is |now )?(?:pass(?:es|ing)|green)\b/i,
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

/** The sentence in which the agent says the work was not verified, or null. */
export function detectDisclaimer(message) {
  const text = String(message ?? '').slice(-20000);
  for (const re of DISCLAIMERS) {
    const found = firstWhere(text, re, aboutChecks);
    if (found) return found;
  }
  return firstWhere(text, FAILING, reportsFailure);
}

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
 * Is the statement about the checks or about this work, and not about the product ("The handler did
 * not run on retry")? It names a check, speaks in the first person, or opens the sentence on its own.
 */
const CHECK = /\b(?:tests?|suite|specs?|build|lint\w*|type ?check\w*|checks?|verification|pruebas|testes|verifich?e|controll[oi])\b/i;
const FIRST_PERSON = /\b(?:I|we)\b|\b(?:ho|abbiamo|sono riuscit[oa]|he|hemos|pude|j[’']ai|nous|ich|wir|verifiquei|executei|rodei|testei)\b/;
const WORK = /\b(?:this|it|that|these|changes?|work|fix|code|modific\w+|lavoro|codice)\s+(?:is|are|was|were|has|have|è|sono)\b/i;
const aboutChecks = (before, match, after) => CHECK.test(before + match + after) || FIRST_PERSON.test(before + match) || WORK.test(before + match)
  || (/^[\W_]*(?:(?:currently|still|yet|status|stato|note|nota|ancora)[\W_]*)?$/i.test(before) && /^[*_\s]*:|^[\W_]*(?:$|yet|because|since|as|here|locally|in|on|perché|ancora|qui)/i.test(after));

/** Tests reported as failing now. "No test fails" and "the failing tests are fixed" report none. */
const FAILING = /\b(?:tests?|suite|specs?|build|checks?)\b[^.!?\n]{0,30}?\b(?:fail(?:s|ing)?|broken|red|fallisc(?:e|ono)|fallit[oaie]|ross[aoi])\b/i;
const NO_FAILURE = /\b(?:no|none|never|not|0|zero|longer|without|if|when|once|unless|fix(?:ed|es)?|was|were|nessun[oa]?|non|mai|se|quando|senza|più|corrett[oaie]|risolt[oaie])\b|n['’]t\b/i;
const reportsFailure = (before, match, after) => !NO_FAILURE.test(before + match) && !/^\s*(?:any ?more|before|earlier|prima)\b/i.test(after);

/** Work that says it is not finished, or a question the person has to answer. */
const UNFINISHED = /\b(?:work in progress|WIP|not (?:yet )?(?:done|finished|complete|ready)|still (?:missing|to do|to be done)|lavori? in corso|non (?:è )?(?:ancora )?(?:finit|complet|pront)[oaie]|manca(?:no)? ancora|resta(?:no)? da)\b/i;
const STEP = /\b(?:step|part|phase|passo|parte|fase) (\d{1,3}) (?:of|di|\/) (\d{1,3})\b/i;
/** "Shall I also update the docs?" offers more work after a finished one: it asks nothing about this. */
const OFFER = /\b(?:want me to|would you like|shall I|should I|do you want|let me know|vuoi che|devo anche|procedo|ti va)\b/i;

/** The sentence that leaves the work open, or null. Read only when the message claims nothing. */
export function detectOpen(message) {
  const text = String(message ?? '').slice(-20000);
  const open = firstWhere(text, UNFINISHED, () => true);
  if (open) return open;
  const step = STEP.exec(text);
  if (step && Number(step[1]) < Number(step[2])) return step[0];
  const last = text.trim().split(/(?<=[.!?])\s+|\n+/).at(-1) ?? '';
  return /\?[\s*_)"»]*$/.test(last) && !OFFER.test(last) ? last.trim().slice(0, 240) : null;
}

/** The sentence around a match, no wider than WINDOW characters on either side. */
function sentenceAround(text, from, to) {
  const lo = Math.max(0, from - WINDOW);
  const hi = Math.min(text.length, to + WINDOW);
  const head = text.slice(lo, from);
  const start = lo + Math.max(head.lastIndexOf('.'), head.lastIndexOf('\n'), head.lastIndexOf('!'), head.lastIndexOf('?')) + 1;
  const tail = /[.\n!?]/.exec(text.slice(to, hi));
  return [start, tail ? to + tail.index + 1 : hi];
}

export const CLAIM_KINDS = Object.freeze(Object.keys(LEXICON));

/** @returns {{kinds: string[], explicit: boolean}} the claim kinds the wording names, in CLAIM_KINDS order */
export function detectClaim(message) {
  const text = String(message ?? '').slice(0, MAX_MESSAGE);
  const kinds = [];
  // A hedged match does not hide a plain one later: "If the tests pass we ship. All tests pass."
  const stands = (m) => {
    const [start, end] = sentenceAround(text, m.index, m.index + m[0].length);
    if (HEDGE.test(text.slice(start, m.index))) return false;
    // "I fixed the bug but I did not run the tests": the sentence takes the claim back itself.
    const sentence = text.slice(start, end);
    return !DISCLAIMERS.some((d) => firstWhere(sentence, d, aboutChecks) !== null);
  };
  for (const [kind, patterns] of Object.entries(LEXICON)) {
    const hit = patterns.some((re) => {
      let n = 0;
      for (const m of text.matchAll(all(re))) {
        if (stands(m)) return true;
        if ((n += 1) >= MAX_MATCHES) break;
      }
      return false;
    });
    if (hit) kinds.push(kind);
  }
  return { kinds, explicit: kinds.length > 0 };
}

export const DEFAULT_CLAIM_REQUIRES = Object.freeze({ test: ['test'], build: ['build'], lint: ['lint'], typecheck: ['typecheck'], done: ['test'] });
