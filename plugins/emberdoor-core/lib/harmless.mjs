/**
 * The only sentences that may become a rule with nobody asked (ROADMAP M102, decision D72). English and Italian.
 *
 * The rule is written the safe way round: not a list of what is dangerous, which always has a hole, but a
 * closed list of what is harmless. The WHOLE sentence must be built from the words of this file, in one of
 * four shapes:
 *
 *   language   "always answer in English", "scrivi sempre i commenti in inglese"
 *   format     "from now on use tabs for indentation", "never use emojis in commit messages"
 *   naming     "always use kebab-case for file names"
 *   tool       "always use pnpm instead of npm": package managers and text search, nothing else
 *
 * One word more, and the sentence waits for a person: that is how a gate, a hook, a permission, a check, a
 * deletion, a publication, a password, a branch or "today" stay out without being named here. Do not add a
 * linter, a test runner, a scanner, a shell or a version control command to the tools: "never use" would
 * then switch off a check.
 */
const either = (words) => `(?:${words})`;

const PACKAGES_AND_SEARCH = either('npm|pnpm|yarn|bun|pip|pipenv|poetry|uv|ripgrep|rg|grep|fd');

/* ------------------------------------------------------------- English */

const EN = {
  language: either('english|british english|american english|italian|french|german|spanish|portuguese|dutch|polish|romanian|greek|ukrainian|turkish|arabic|hindi|japanese|chinese|korean'),
  text: either('replies|answers|commit messages|comments|code comments|documentation|docs|variable names|function names'),
  format: either('tabs|spaces|(?:two|four|2|4) spaces|single quotes|double quotes|semicolons|trailing commas|iso 8601|iso 8601 dates|24-hour times|metric units|conventional commits|markdown|tables|bullet lists|bullet points|numbered lists|short sentences|short paragraphs|sentence case|title case|emojis|emoji'),
  place: either('indentation|strings|dates|times|lists|headings|titles|json|yaml|html|css|javascript|typescript|python|markdown|replies|answers|commit messages|comments|documentation|docs'),
  style: either('camelcase|camel case|pascalcase|pascal case|snake_case|snake case|kebab-case|kebab case|screaming_snake_case|upper case|lower case'),
  named: either('files|file names|folders|folder names|variables|functions|classes|constants|components|branches|branch names|tables|columns|css classes|json keys|test files'),
};
const the = '(?:(?:the|your|all|all the) )?';
const enNamed = `${the}${EN.named}(?:(?:, | and |, and )${EN.named})*`;
const enUse = [
  `${PACKAGES_AND_SEARCH}(?: (?:in|for) this project)?`,
  `${EN.format}(?: (?:for|in) ${the}${EN.place})?`,
  `${EN.style}(?: (?:for|in) ${enNamed})?`,
];
const enDo = either([
  ...enUse.map((x) => `use ${x}`),
  `use ${PACKAGES_AND_SEARCH}(?:,? not|,? and not| instead of| rather than) ${PACKAGES_AND_SEARCH}`,
  `prefer ${PACKAGES_AND_SEARCH} (?:to|over) ${PACKAGES_AND_SEARCH}`,
  `(?:answer|reply|respond|write)(?: to me)? in ${EN.language}`,
  `write ${the}${EN.text} in ${EN.language}`,
  `use ${EN.language} (?:for|in) ${the}${EN.text}`,
  `(?:name|write) ${enNamed} in ${EN.style}`,
].join('|'));
const enNot = either(enUse.map((x) => `use ${x}`).join('|'));
const FROM_NOW = '(?:from now on|going forward),? (?:please,? )?';

/* ------------------------------------------------------------- Italian */

const IT = {
  language: either('italiano|inglese|inglese britannico|inglese americano|francese|tedesco|spagnolo|portoghese|olandese|polacco|rumeno|greco|ucraino|turco|arabo|hindi|giapponese|cinese|coreano'),
  text: either('(?:le )?risposte|(?:i )?messaggi di commit|(?:i )?commenti|(?:la )?documentazione|(?:i )?nomi delle variabili|(?:i )?nomi delle funzioni'),
  format: either("(?:i )?tab|(?:gli )?spazi|(?:due|quattro|2|4) spazi|(?:gli )?apici singoli|(?:le )?virgolette doppie|(?:i )?punti e virgola|(?:le )?virgole finali|(?:il formato )?iso 8601|(?:il )?formato 24 ore|(?:le )?unità metriche|(?:i )?conventional commits|(?:il )?markdown|(?:le )?tabelle|(?:gli )?elenchi puntati|(?:gli )?elenchi numerati|frasi brevi|paragrafi brevi|(?:le )?emoji"),
  place: either("l'indentazione|le stringhe|le date|gli orari|gli elenchi|i titoli|json|yaml|html|css|javascript|typescript|python|markdown|le risposte|i messaggi di commit|i commenti|la documentazione"),
  placeIn: either('nelle stringhe|nelle date|negli elenchi|nei titoli|nelle risposte|nei messaggi di commit|nei commenti|nella documentazione'),
  style: either('camelcase|pascalcase|snake_case|kebab-case|screaming_snake_case'),
  named: either('i file|i nomi dei file|le cartelle|i nomi delle cartelle|le variabili|le funzioni|le classi|le costanti|i componenti|i branch|i nomi dei branch|le tabelle|le colonne|le classi css|le chiavi json|i file di test'),
};
const itNamed = `${IT.named}(?:(?:, | e |, e )${IT.named})*`;
const itUse = [
  `${PACKAGES_AND_SEARCH}(?: (?:in|per) questo progetto)?`,
  `${IT.format}(?: (?:per ${IT.place}|${IT.placeIn}))?`,
  `(?:il )?${IT.style}(?: per ${itNamed})?`,
];
/** `always` is what stands after the verb: "usa sempre ...", or nothing after "da ora in poi". */
const itDo = (always) => either([
  ...itUse.map((x) => `usa ${always}${x}`),
  `usa ${always}${PACKAGES_AND_SEARCH}(?:,? non|,? e non| invece di| al posto di) ${PACKAGES_AND_SEARCH}`,
  `(?:rispondi|rispondimi|scrivi|scrivimi) ${always}in ${IT.language}`,
  `scrivi ${always}${IT.text} in ${IT.language}`,
  `usa ${always}l'${IT.language} per ${IT.text}`,
  `(?:nomina|scrivi) ${always}${itNamed} in ${IT.style}`,
].join('|'));
const itNot = either(itUse.join('|'));
const DA_ORA = "(?:da ora in poi|d'ora in poi|d'ora in avanti),? ";

const SHAPES = [
  `(?:please,? )?(?:(?:${FROM_NOW})?always |${FROM_NOW})${enDo}`,
  `(?:please,? )?(?:(?:${FROM_NOW})?never |${FROM_NOW}(?:do not|don't) )${enNot}`,
  `(?:per favore,? )?(?:${DA_ORA})?${itDo('sempre ')}`,
  `(?:per favore,? )?${DA_ORA}${itDo('')}`,
  `(?:per favore,? )?(?:${DA_ORA})?(?:non usare mai|mai usare) ${itNot}`,
  `(?:per favore,? )?${DA_ORA}non usare ${itNot}`,
].map((shape) => new RegExp(`^${shape}[.!]*$`, 'i'));

/** True when the whole sentence is a harmless preference. Anything else waits for a person. */
export function mayBecomeRule(sentence) {
  const s = String(sentence).normalize('NFC').replace(/[’‘]/g, "'").replace(/[ \t]+/g, ' ').trim();
  return SHAPES.some((shape) => shape.test(s));
}
