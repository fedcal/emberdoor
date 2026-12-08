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
  /\bnot verified\b|\bunverified\b|\buntested\b|\bwithout running\b|\bunable to (?:run|verify|test)\b/i,
  /\b(?:did|have|has|had|could|can|was|were|am|is|are)(?: not|n[’']t|not)\b[^.!?\n]{0,40}\b(?:run|ran|executed?|verif(?:y|ied)|test(?:ed)?)\b/i,
  /\bnon verificat[oaie]\b|\bnon testat[oaie]\b|\bsenza eseguire\b|\bnon (?:ho|abbiamo|è stat[oa]|sono stat[ie]|ho potuto|è stato possibile)\b[^.!?\n]{0,40}\b(?:eseguit[oaie]|lanciat[oaie]|verificat[oaie]|testat[oaie]|eseguire|lanciare|verificare)\b/i,
  /\bno verificad[oa]s?\b|\bsin ejecutar\b|\bno (?:he|hemos|pude|se han?|han)\b[^.!?\n]{0,40}\b(?:ejecutad[oa]s?|ejecutar|verificad[oa]s?|verificar|probad[oa]s?)\b/i,
  /\bnon vérifiée?s?\b|\bsans (?:exécuter|lancer)\b|\bn[’'](?:ai|a|avons|ont)\s+pas\b[^.!?\n]{0,40}(?:exécut|lanc|vérifi)\w+/i,
  /\bnicht (?:verifiziert|ausgeführt|getestet|geprüft)\b|\bungetestet\b|\bohne\b[^.!?\n]{0,30}\bauszuführen\b/i,
  /\bnão (?:verifiquei|executei|rodei|testei|verificad[oa]s?|testad[oa]s?|foi possível (?:executar|rodar|verificar))\b|\bsem (?:executar|rodar)\b/i,
];

/** The sentence in which the agent says the work was not verified, or null. */
export function detectDisclaimer(message) {
  const text = String(message ?? '').slice(-20000);
  for (const re of DISCLAIMERS) {
    const m = re.exec(text);
    if (!m) continue;
    const [start, end] = sentenceAround(text, m.index, m.index + m[0].length);
    return text.slice(start, end).trim().replace(/\s+/g, ' ').slice(0, 240);
  }
  return null;
}

function sentenceAround(text, from, to) {
  const start = Math.max(text.lastIndexOf('.', from - 1), text.lastIndexOf('\n', from - 1), text.lastIndexOf('!', from - 1), text.lastIndexOf('?', from - 1)) + 1;
  const ends = ['.', '\n', '!', '?'].map((c) => text.indexOf(c, to)).filter((n) => n >= 0);
  return [start, ends.length ? Math.min(...ends) + 1 : text.length];
}

export const CLAIM_KINDS = Object.freeze(Object.keys(LEXICON));

/** @returns {{kinds: string[], explicit: boolean}} the claim kinds the wording names, in CLAIM_KINDS order */
export function detectClaim(message) {
  const text = String(message ?? '');
  const kinds = [];
  for (const [kind, patterns] of Object.entries(LEXICON)) {
    const hit = patterns.some((re) => {
      const m = re.exec(text);
      if (!m) return false;
      const [start, end] = sentenceAround(text, m.index, m.index + m[0].length);
      if (HEDGE.test(text.slice(start, m.index))) return false;
      // "I fixed the bug but I did not run the tests": the sentence takes the claim back itself.
      return !DISCLAIMERS.some((d) => d.test(text.slice(start, end)));
    });
    if (hit) kinds.push(kind);
  }
  return { kinds, explicit: kinds.length > 0 };
}

export const DEFAULT_CLAIM_REQUIRES = Object.freeze({ test: ['test'], build: ['build'], lint: ['lint'], typecheck: ['typecheck'], done: ['test'] });
