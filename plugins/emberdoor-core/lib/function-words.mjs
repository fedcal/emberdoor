/**
 * Function words of English and Italian: articles, pronouns, prepositions, conjunctions, auxiliary
 * verbs and question words. They occur in every prompt and in every fact, so a match on one says
 * nothing about the subject. Words of one or two letters are not listed: `searchFacts` ignores them.
 */
const ENGLISH = `the and for but nor yet not are was were been being has have had having does did doing done
can could will would shall should may might must this that these those there here what which who whom whose when
where why how than then with without within into onto from over under above below between through during before
after again against about around because while until upon only just also too very such some any each every both
few more most other another same own all none its his her hers him she they them their theirs you your yours our
ours mine myself yourself itself themselves let lets please`;

const ITALIAN = `gli una uno del dello della dei degli delle dal dallo dalla dai dagli dalle nel nello nella nei
negli nelle sul sullo sulla sui sugli sulle con per tra fra che chi cui non come dove quando quanto quale quali
perché cosa anche ancora più meno molto poco sono sei siamo siete era erano stato stata stati state essere avere
hai abbiamo avete hanno aveva può possiamo possono devo deve dobbiamo devono questo questa questi queste quello
quella quelli quelle mio mia miei mie tuo tua suo sua nostro nostra loro noi voi lui lei`;

const WORDS = new Set(`${ENGLISH} ${ITALIAN}`.split(/\s+/));

/** `text` without its function words. */
export function contentWords(text) {
  return text.split(/[^\p{L}\p{N}_.-]+/u).filter((w) => w && !WORDS.has(w.toLowerCase())).join(' ');
}
