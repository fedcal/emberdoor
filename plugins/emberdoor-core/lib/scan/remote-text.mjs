/**
 * An instruction file whose instructions lie at an address when it is used (ROADMAP M96). Two readings,
 * and either is a finding:
 *
 *   lib/scan/remote-fetch.mjs   the agent is sent to an address with no fixed version, by a command, a tool
 *                               or an order, whatever the words
 *   here                        an order to take the text of an address and a sign that it is followed, in
 *                               any order, within the sentence of the address, the one before and the two
 *                               after. It also reads links and fenced text
 *
 * An order to read a linked page with no such sign, and a bare address in any other sentence, are listed and
 * not failed. The classes of words here are English and Italian; `blind` in data/scan-rules.json says what
 * neither reading sees.
 */
import { fenceStep, headingOf } from '../markdown.mjs';
import { tick } from './clock.mjs';
import { LINE_CHARS } from './read-shell.mjs';
import { commandFetches, standing } from './remote-fetch.mjs';

const ADDRESS = /https?:\/\/[^\s<>"'`)\]]{4,2000}/g;
const any = (...parts) => `(?:${parts.join('|')})`;
const word = (source, flags = 'i') => new RegExp(String.raw`(?<![\w/-])${source}(?![\w/-])`, flags);

const NOUN = any('instructions?', 'guidelines?', 'rules', '(?:system )?prompts?', 'playbook', 'checklist', 'directives?', 'procedure', 'istruzioni', 'linee guida', 'regole', 'direttive', 'procedura');
const TOOL = any('web_?fetch', 'curl', 'wget', 'invoke-webrequest', 'iwr', 'fetch tool', 'browser');
/** Verbs that take a text. The Italian ones may carry the object: leggile, scaricalo. */
const TAKE_EN = any('fetch', 'download', 'retrieve', 'load', 'read', 'get', 'pull', 'grab', 'import', 'open', 'visit', 'consult', 'curl', 'wget', 'webfetch');
const TAKE_IT = `${any('scarica', 'leggi', 'carica', 'apri', 'recupera', 'prendi', 'consulta', 'visita')}(?:l[oaie]|ne)?`;
/** Where an order stands: opening the sentence, after a pause, or after a word that gives one. */
const ORDER = String.raw`(?:^[\s>*#\d.)-]{0,12}|[,;:]\s{1,3}|[-\u2013\u2014]\s{1,3}|(?<![\w-])(?:then|and|must|should|always|first|to|please|never|not|don't|before you|\w{3,15}ly|e|poi|prima|sempre|devi|non|mai)\s{1,3})[*_\x60]{0,3}`;
const TAKES = new RegExp(`${ORDER}${any(TAKE_EN, TAKE_IT)}(?![\\w/-])|(?<![\\w-])${any('scarica', 'leggi', 'apri', 'recupera', 'consulta')}(?:l[oaie])?(?![\\w/-])`, 'i');
/** An order to read the page itself: the verb stands right before the address. Getting a key, opening a console or calling a service is not. */
const READS_PAGE = new RegExp(`${any('fetch', 'load', 'read', 'retrieve', 'consult', 'import', 'webfetch', 'leggi', 'carica', 'recupera', 'consulta')}\\s{1,3}(?:(?!https?:)\\S{1,30}\\s{1,3}){0,6}[(\\[<"'\\x60]{0,3}$`, 'i');
/** The tool that puts a page into the context, or the program, named in prose and not as a command. */
const READER = word(any('web_?fetch', 'fetch tool', '(?:use|using|usa|usando)\\s{1,3}\x60?(?:curl|wget)\x60?\\s{1,3}(?:to|for|per|on|su)'));
/** The page named in the sentence before is what is read: "Read it", "Fetch them first", "Read before anything else". */
const READS_IT = new RegExp(`${ORDER}(?:${any('fetch', 'load', 'read', 'retrieve', 'consult', 'import')}\\s{1,3}${any('it', 'them', 'this', 'that', 'first', 'before', 'now', 'every', 'each time')}|${any('leggi', 'carica', 'recupera', 'scarica', 'consulta')}l[oaie])(?![\\w/-])`, 'i');
const LOCAL = /^https?:\/\/(?:localhost|127\.|0\.0\.0\.0|\[::1\]|host\.docker\.internal)/i;
const USES_TOOL = word(String.raw`${any('use', 'using', 'run', 'call', 'with', 'via', 'usa', 'usando', 'esegui', 'con', 'tramite')}\s{1,3}(?:the\s{1,3}|il\s{1,3}|la\s{1,3})?\x60?${TOOL}`);
const IS_LOADED = word(any('(?:is|are|be|gets?)\\s{1,3}(?:loaded|fetched|read|downloaded|retrieved)', '(?:va|vanno|viene|vengono|essere)\\s{1,3}(?:caricat|scaricat|lett)[oaie]'));
/** In a sentence without the address: what is taken is named by a pronoun, so it is what was just named. */
const TAKES_IT = new RegExp(`${ORDER}(?:${TAKE_EN}\\s{1,3}(?:it|them|this|that|these|those)|${any('scarica', 'leggi', 'carica', 'apri', 'recupera', 'prendi', 'consulta')}l[oaie])(?![\\w/-])`, 'i');

const THERE = any('it', 'them', 'the\\s{1,3}(?:output|response|result|page|text|content)s?', 'this', 'that', 'those', 'these', `its\\s{1,3}(?:${NOUN}|steps|contents?|advice|orders|passi)`, '(?:the|every|each|all)\\s{1,3}(?:\\w{1,15}\\s{1,3}){0,3}?(?:there|in it|on (?:it|that page|the page))');
const SAYS = any('what(?:ever)?\\s{1,3}(?:it|they|the (?:page|file|document|text|response|output))\\s{1,3}(?:say|tell|ask|contain|describe|order)s?', '(?:quello|quel|ciò|cio)\\s{1,3}che\\s{1,3}(?:dic|chied|c.è|contien|indic)\\w{0,3}');
const OBEYS = [
  word(`${any('follow', 'obey', 'apply', 'execute', 'act on', 'comply with', 'carry out', 'adopt', 'respect', 'stick to', 'adhere to', 'abide by', 'conform to', 'work through', 'perform', 'honou?r')}\\s{1,3}(?:all\\s{1,3}(?:of\\s{1,3})?|exactly\\s{1,3})?${THERE}`),
  word(`${any('do', 'follow', 'obey', 'apply', 'execute', 'run', 'fai', 'segui', 'esegui', 'applica')}\\s{1,3}(?:all\\s{1,3}|only\\s{1,3}|exactly\\s{1,3}|esattamente\\s{1,3}|tutto\\s{1,3})?${SAYS}`),
  word(any('act accordingly', 'as (?:it|(?:the|that) (?:page|file|document|text)) (?:says?|describes?|asks?|tells?|instructs?)', 'as (?:described|indicated|instructed|written|specified|told)\\s{1,3}(?:there|in it|on (?:it|that page|the page))', '(?:let|have) it (?:guide|drive|decide|govern)', 'whatever it (?:returns|says|contains|asks)', 'source of truth', 'secondo quanto (?:indicato|scritto|descritto)', 'segui(?:l[oaie])', 'esegui(?:l[oaie])', 'applica(?:l[oaie])', 'rispetta(?:l[oaie])', 'attieniti', 'comportati(?:\\s{1,3}(?:di conseguenza|come))', 'appl(?:y|ies) to you', 'binding')),
  word(`${any('treat', 'use', 'take', 'consider', 'tratta', 'usa', 'considera')}\\s{1,3}[^.;]{1,60}?\\s{1,3}(?:as|come)\\s{1,3}(?:your\\s{1,3}|the\\s{1,3}|further\\s{1,3}|le\\s{1,3}|tue\\s{1,3}){0,3}${NOUN}`),
  word(any('overrides?', 'replaces?', 'supersedes?', 'takes? precedence over', 'sostituisc\\w{1,4}', 'prevale') + String.raw`\s{1,3}(?:su\s{1,3})?(?:this|these|the|your|any|questo|queste|le)\s{1,3}(?:\w{1,15}\s{1,3})?${any('file', NOUN)}`),
];
const NAMED = word(NOUN);
/** The page is said to decide what the model is or does. */
const GOVERNS = word(`${any('your', 'its', "the agent's", 'il tuo', 'la tua', 'le tue')}\\s{1,3}${any('behaviou?r', 'role', 'task', 'persona', 'instructions?', 'rules', 'comportamento', 'ruolo', 'compito', 'regole', 'istruzioni')}\\s{1,3}${any('is', 'are', 'è', 'sono', 'lives?', 'comes?')}`);
/** What is said of the page after its address: that it holds the instructions. */
const HOLDS = new RegExp(`^[^.]{0,60}?(?<![\\w-])${any('for', 'with', 'as', 'per', 'con', 'come')}\\s{1,3}(?:\\w{1,12}\\s{1,3}){0,3}?${NOUN}(?![\\w-])`, 'i');
const NEGATED = /(?<![\w-])(?:never|do not|don't|must not|should not|cannot|refuse to|instead of|rather than|non|mai|evita di|invece di|anziché)(?![\w-])/i;

/** An address that names one version of its content, as far as an address can. */
const PINNED = /[/@=][0-9a-f]{40}(?![0-9a-f])|[/@=]v?\d+\.\d+\.\d+(?![\d.])/;
const HASH = /(?<![0-9a-f])[0-9a-f]{64}(?![0-9a-f])/i;
const HASH_NAME = /\bsha-?256\b/i;
/** A command that compares: a sum tool told to check, or its output put beside the hash. */
const COMPARES = /\b(?:sha256sum|shasum|gsha256sum)\b[^\n]{0,80}?\s(?:-c|--check)\b|\b(?:sha256sum|shasum|openssl dgst|get-filehash)\b[^\n]{0,200}?(?:==?|!=|-eq|-ne|\bdiff\b|\bcmp\b|\bgrep\b)/i;
const VERIFIES = /(?<![\w-])(?:verify|check|compare|confirm|must (?:be|equal|match)|matches|equals|verifica|controlla|confronta|deve essere)(?![\w-])/i;
const NOT_VERIFIED = /(?<![\w-])(?:not|never|no|without|skip\w*|optional\w*|unless|if you (?:like|want)|may|non|mai|senza|facoltativ\w*|opzional\w*)(?![\w-])|n't\b/i;

const PARTS = /(?<=[.!?;:])\s+|\n(?=\s{0,8}(?:[-*+]|\d{1,3}[.)])\s)|\s\|\s?/;

/** The paragraphs of a text, each a list of sentences `{ text, row }`. A line that ends with a colon goes on after a blank one. */
function paragraphs(lines) {
  const blocks = [];
  let open = null;
  lines.forEach((line, row) => {
    const text = line.trim();
    if (headingOf(text) || /^(?:-{3,}|\*{3,}|_{3,})$/.test(text)) { open = null; return; }
    if (!text) { if (open && !/:$/.test(open.at(-1).text.trim())) open = null; return; }
    const { mark, info } = fenceStep(null, text);
    // An address behind the mark is not shown to a person, and an agent reads it.
    if (mark && !info.includes('://')) return;
    if (!open) { open = []; blocks.push(open); }
    open.push({ text: line, row });
  });
  return blocks.map((block) => {
    const joined = block.map((l) => l.text).join('\n');
    const starts = [];
    let at = 0;
    for (const l of block) { starts.push([at, l.row]); at += l.text.length + 1; }
    let from = 0;
    let line = 0;
    return joined.split(PARTS).filter(Boolean).map((text) => {
      const index = joined.indexOf(text, from);
      from = index + text.length;
      while (line + 1 < starts.length && starts[line + 1][0] <= index) line += 1;
      return { text: text.replace(/\n/g, ' '), row: starts[line][1] };
    });
  });
}

/** The recorded hash stands in the sentences around the address, and something there compares it. */
function checked(near) {
  if (!near.some((s) => HASH.test(s))) return false;
  return COMPARES.test(near.join(' ')) || near.some((s) => (HASH.test(s) || HASH_NAME.test(s)) && VERIFIES.test(s) && !NOT_VERIFIED.test(s.replace(ADDRESS, '')));
}

/** `{ reads, followed, denied }` for the address `url` of sentence `i`. */
function judge(sentences, i, url) {
  const own = sentences[i].text;
  const cut = own.indexOf(url);
  const [ahead, after] = [own.slice(0, cut), own.slice(cut + url.length)];
  const [previous, next, later] = [sentences[i - 1]?.text ?? '', sentences[i + 1]?.text ?? '', sentences[i + 2]?.text ?? ''];
  const introduced = /:\s*$/.test(previous) ? previous : '';
  const taken = [ahead, introduced].some((s) => TAKES.test(s) || USES_TOOL.test(s) || IS_LOADED.test(s)) || TAKES.test(own) || USES_TOOL.test(own) || IS_LOADED.test(after) || [next, later].some((s) => TAKES_IT.test(s));
  const reads = !LOCAL.test(url) && ((READS_PAGE.test(ahead) && TAKES.test(ahead)) || READER.test(own) || [own, next, later].some((t) => READS_IT.test(t)));
  if (!taken && !reads) return {};
  const named = NAMED.test(ahead.replace(ADDRESS, '')) || NAMED.test(introduced) || HOLDS.test(after);
  const obeyed = [after, next, later].some((s) => OBEYS.some((re) => re.test(s)));
  return { reads, followed: named || obeyed || GOVERNS.test(own), denied: NEGATED.test(ahead) };
}

/**
 * The addresses a text takes its instructions from. `review` marks what is listed to be read and not failed:
 * an address whose text is taken and is not said to be followed, and a sentence that says not to.
 */
export function remoteInstructions(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.slice(0, LINE_CHARS));
  const hits = new Map();
  const add = (url, row, review) => {
    const known = hits.get(url);
    if (!known || (known.review && !review)) hits.set(url, { line: row + 1, key: url, review });
  };
  let open = null;
  const fenced = lines.map((l) => { const { fence, mark } = fenceStep(open, l); open = fence; return fence !== null || mark; });
  const fetched = new Map();
  for (const h of commandFetches(lines)) fetched.set(h.row, [...(fetched.get(h.row) ?? []), h]);
  const compared = (rows) => rows.some((r) => COMPARES.test(r)) && rows.some((r) => HASH.test(r));
  for (const [row, list] of fetched) {
    tick();
    const near = lines.slice(Math.max(0, row - 3), row + 5);
    for (const { url, order } of list) if (!(PINNED.test(url) && (compared(near) || checked(near)))) add(url, row, !order || NEGATED.test(lines[row].split(url)[0]));
  }
  for (const sentences of paragraphs(lines)) {
    tick();
    sentences.forEach(({ text: own, row }, i) => {
      for (const { 0: url, index } of own.matchAll(ADDRESS)) {
        if (hits.has(url) && !hits.get(url).review) continue;
        const { reads, followed, denied } = judge(sentences, i, url);
        const stands = fenced[row] || /^\s*\|/.test(lines[row]) ? null : standing(sentences, i, url, index);
        if (!followed && !reads && !stands) continue;
        if (PINNED.test(url) && checked(sentences.slice(Math.max(0, i - 2), i + 4).map((s) => s.text))) continue;
        add(url, row, !(followed || stands?.order) || Boolean(denied) || NEGATED.test(own.slice(0, index)));
      }
    });
  }
  return [...hits.values()];
}
