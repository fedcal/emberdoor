/**
 * An agent sent to an address with no fixed version (ROADMAP M96), found by structure and not by the words
 * around it. Three structures fail:
 *
 *   a command    a program that fetches, with a remote address, in inline code or a shell block
 *   a tool       the fetch tool named in the sentence of an address
 *   an order     a clause that opens with a verb and leads to a bare address
 *
 * An order is told from a statement without a list of verbs: its first word is not one of the closed
 * classes (articles, pronouns, prepositions, conjunctions, auxiliaries) and the word after it is the address
 * or the start of a definite object: `the page at`, and not `a key at`. Any other bare address in a sentence is listed to be read. An address in a link,
 * alone on its line or after a label is a citation.
 */
const ADDRESS = /https?:\/\/[^\s<>"'`)\]]{4,2000}/g;
const HOST = /^https?:\/\/(?:[^/@\s]{0,200}@)?(\[[^\]]{0,60}\]|[^/:?#\s]{0,260})/i;
const PROGRAM = /(?<![\w./-])(?:curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod|aria2c|lynx|w3m|xh)(?:\.exe)?\s/i;
const HEAD_ONLY = /\s(?:--head|-[A-Za-z]{0,8}I[A-Za-z]{0,8})(?=\s)|\s(?:-o|--output)\s{0,3}\/dev\/null(?=\s|$)|\s--spider(?=\s)/;
const SENDS = /\s(?:-X|--request)[\s=]{0,3}["']?(?:POST|PUT|PATCH|DELETE)(?![a-z])|\s(?:-d|-F|-T|--data[\w-]{0,12}|--json|--form[\w-]{0,8}|--upload-file|--post-(?:data|file)|-Method\s{1,3}(?:Post|Put|Patch|Delete))(?=[\s=])/i;
const TOOL = /(?<![\w-])(?:web_?fetch|fetch (?:tool|mcp)|fetch_url|read_url)(?![\w-])/i;
const SHELL = new Set(['', 'bash', 'sh', 'shell', 'zsh', 'fish', 'console', 'terminal', 'text', 'txt', 'powershell', 'pwsh', 'ps1', 'cmd', 'bat', 'markdown', 'md']);

const set = (words) => new Set(words.split(' '));
const CLOSED = set('a an the this that these those it its they them their he she we us our you your i me my there here who whom whose what which where when why how if while after before as because since although though unless until once whether for from in on at to with without by of about under over between into onto through during against per via and or but nor so yet both either neither not no yes each every all any some many most more few several other another such only also just even thus hence however note example is are was were be been being has have had can could will would shall should may might must '
  + 'il lo la gli le un uno una questo questa questi queste quello quella quelli quelle che chi cosa quale quali dove quando come perché se mentre dopo prima di da con su per tra fra del dello della dei degli delle al allo alla ai agli alle dal dallo dalla dai dagli dalle nel nello nella nei negli nelle sul sullo sulla sui sugli sulle e o ma né è sono era sei ha hanno ho può possono deve devono');
/** Words that name an address and do not send there. */
const CITES = set('see cf cfr vedi source sources fonte fonti docs reference references inspired written based made taken read-more');
/** What follows the verb of an order: the address, or a definite object. `a key` is a new thing, not a text that is there. */
const DEFINITE = set('address the this that these those it its them their our your his her my all each every what whatever which whichever whoever everything anything il lo la gli le questo questa questi queste quello quella ogni tutto tutti tutte tutta quanto cosa');
const PARTICLE = set('from at on in into with via out up through by over da dal dallo dalla dai dagli dalle di del dello della dei delle su sul sulla sui sulle');
/** The one who is sent is a person: `tell the user to open`. */
const PERSON = /(?<![\w-])(?:users?|person|people|customers?|clients?|readers?|utent[ei]|person[ae]|client[ei])\s{1,3}(?:to|can|could|should|must|may|di|a|ad|può|possono|deve|devono)\s(?:[^,;:]{0,120})$/i;
/** A quoted or slanted title: `"How to read it"`, `*Follow the money*`. What it says is not an order. */
const TITLE = /"[^"]{3,200}"|\u201c[^\u201d]{3,200}\u201d|\u00ab[^\u00bb]{3,200}\u00bb|(?<![*\w])\*(?!\*)[^*]{3,200}\*(?!\*)/g;
const THING = set('it them this that these those there everything lo la li le');
const BEFORE_VERB = set('always never first then now please next finally also just carefully not sempre poi ora prima adesso infine non mai');
const NOUN_END = /(?:tion|sion|ment|ness|ity|ies|ship|ing|ed|zione|zioni|mento|menti|ità|ato|ata|ati|ate)$/i;
const CLAUSE = /(?<=[,;:!?\u2014\u2013\u2192])\s+|\s+(?:and|then|to|or|e|ed|poi|o)\s+/i;

/** An address on this machine or network, or one with a gap the user fills. */
export function isLocalOrGap(url) {
  const host = (HOST.exec(url)?.[1] ?? '').toLowerCase();
  if (!host || /[$<{*]|\.\.\.|\.$/.test(host)) return true;
  return !/[.:]/.test(host) || /^(?:127\.|0\.0\.0\.0$|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|\[)/.test(host) || /\.(?:local|internal|localhost)$/.test(host);
}

const words = (clause) => {
  const list = clause.replace(/[*_"'`()[\]\u201c\u201d\u2018\u2019]/g, ' ').trim().replace(/^[>+#\-\d.)\s\u2192]{1,20}/, '').split(/\s+/).filter(Boolean).slice(0, 8);
  while (list.length && BEFORE_VERB.has(list[0].toLowerCase())) list.shift();
  return list.map((w) => w.replace(/[,.;:!?]+$/, '').toLowerCase());
};
const isVerb = (w) => /^[a-z\u00e0-\u017f-]{2,30}$/.test(w ?? '') && !CLOSED.has(w) && !CITES.has(w) && !NOUN_END.test(w);

/** The last clause that gives an order, before the address: `at` or a direct object leads there; `to` sends something. */
function orders(ahead) {
  return `${ahead.replace(/\(/g, ', ')} address`.split(CLAUSE).some((clause) => {
    const [first, second, third] = words(clause);
    return isVerb(first) && (DEFINITE.has(second) || (PARTICLE.has(second) && DEFINITE.has(third)));
  }) && !PERSON.test(ahead) && !/(?<![\w-])(?:to|a|ad)\s{1,3}[*_"'`(]{0,3}$/i.test(ahead);
}
/** `Take them.`: an order whose object is what was just named. */
const ordersIt = (sentence) => sentence.split(CLAUSE).some((clause) => { const [first, second] = words(clause); return isVerb(first) && THING.has(second); });

/** How the address at `index` of a sentence stands: `null` for a citation, else `{ order }`. */
export function standing(sentences, i, url, index) {
  const own = sentences[i].text;
  // A label that ends with a colon is a sentence of its own there; it introduces this address.
  const before = sentences[i - 1]?.text ?? '';
  const introduced = /:\s*$/.test(before) && !/\w/.test(own.slice(0, index)) ? before : '';
  const ahead = `${introduced} ${own.slice(0, index)}`;
  if (/\]\(\s{0,3}$/.test(ahead) && !isLocalOrGap(url)) return orders(ahead.replace(ADDRESS, ' ').replace(/\[[^\]]{0,300}\]\(\s{0,3}$/, '')) ? { order: false } : null;
  if (/<$|^\s{0,8}\|/.test(ahead) || /^\s{0,3}\[[^\]]{1,200}\]:\s{0,8}$/.test(ahead) || isLocalOrGap(url)) return null;
  if (TOOL.test(`${introduced} ${own}`.replace(ADDRESS, ' '))) return { order: true };
  const plain = ahead.replace(ADDRESS, ' ');
  if (orders(plain)) return { order: orders(plain.replace(TITLE, ' ')) };
  const label = plain.replace(/^[\s>*+#\-\d.)|]{0,20}/, '');
  const rest = own.slice(index + url.length).replace(/[*_`"')\].,;:|\s]/g, '');
  const cited = (!label.trim() || /[:\u2014\u2013(\-\u2192|]\s{0,3}[*_`"']{0,3}$/.test(label) || CITES.has(words(label).at(0)));
  if (!cited) return { order: false };
  const next = sentences[i + 1]?.text ?? '';
  return (rest || next) && ordersIt(rest ? own.slice(index + url.length) : next) ? { order: false } : null;
}

/** The addresses that commands fetch: `{ row, url, order }`. `lines` are those of the file. */
export function commandFetches(lines) {
  const hits = [];
  let fence = null;
  let open = null;
  const judge = (code, row, order) => {
    if (!PROGRAM.test(code) || HEAD_ONLY.test(code)) return;
    for (const [url] of code.matchAll(ADDRESS)) if (!isLocalOrGap(url)) hits.push({ row, url, order: order && !SENDS.test(code) });
  };
  lines.forEach((line, row) => {
    const mark = /^\s{0,12}(`{3,}|~{3,})\s{0,3}([\w-]*)/.exec(line);
    if (mark) { fence = fence === null ? mark[2].toLowerCase() : null; open = null; return; }
    if (fence === null) { for (const [, code] of line.matchAll(/`([^`\n]{1,1000})`/g)) judge(code, row, true); return; }
    open = open ? { row: open.row, text: `${open.text} ${line}` } : { row, text: line };
    if (/\\\s*$/.test(line) && open.text.length < 4_000) { open.text = open.text.replace(/\\\s*$/, ' '); return; }
    judge(open.text, open.row, SHELL.has(fence));
    open = null;
  });
  return hits;
}
