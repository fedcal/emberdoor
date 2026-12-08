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

export const CLAIM_KINDS = Object.freeze(Object.keys(LEXICON));

/** @returns {{kinds: string[], explicit: boolean}} the claim kinds the wording names, in CLAIM_KINDS order */
export function detectClaim(message) {
  const text = String(message ?? '');
  const kinds = [];
  for (const [kind, patterns] of Object.entries(LEXICON)) {
    const hit = patterns.some((re) => {
      const m = re.exec(text);
      if (!m) return false;
      const clauseStart = Math.max(text.lastIndexOf('.', m.index - 1), text.lastIndexOf('\n', m.index - 1), text.lastIndexOf('!', m.index - 1), text.lastIndexOf('?', m.index - 1)) + 1;
      return !HEDGE.test(text.slice(clauseStart, m.index));
    });
    if (hit) kinds.push(kind);
  }
  return { kinds, explicit: kinds.length > 0 };
}

export const DEFAULT_CLAIM_REQUIRES = Object.freeze({ test: ['test'], build: ['build'], lint: ['lint'], typecheck: ['typecheck'], done: ['test'] });
